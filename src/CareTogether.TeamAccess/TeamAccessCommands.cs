using System.Collections.Immutable;
using CareTogether.Resources.Accounts;
using Spectre.Console;

namespace CareTogether.TeamAccess;

public sealed class TeamAccessCommands
{
    private readonly CliOptions options;
    private readonly TeamAccessConfig config;
    private readonly StorageConnection storage;
    private readonly TenantCatalog catalog;
    private readonly EventStage stage = new();
    private readonly AccessExecutor executor;

    public TeamAccessCommands(
        CliOptions options,
        TeamAccessConfig config,
        StorageConnection storage
    )
    {
        this.options = options;
        this.config = config;
        this.storage = storage;
        catalog = new TenantCatalog(storage.Client);
        executor = new AccessExecutor(storage.Client, config.OperatorMember.UserId, stage);
    }

    public async Task<int> TenantsAsync()
    {
        var tenants = await LoadTenantsAsync();

        var table = new Table().AddColumns("Tenant", "Organization ID", "Locations");
        foreach (var tenant in tenants)
            table.AddRow(
                Markup.Escape(tenant.Name),
                tenant.Id.ToString(),
                Markup.Escape(string.Join("\n", tenant.Locations.Select(location => location.Name)))
            );

        AnsiConsole.Write(table);
        return 0;
    }

    public async Task<int> StatusAsync()
    {
        var tenants = await LoadTenantsAsync();
        var tenantFilter =
            options.Tenant == null ? null : TenantSelection.Match(tenants, options.Tenant);
        var members = await LoadAccountsAsync(SelectedMembersOrAll());

        var table = new Table().AddColumns("Member", "Tenant", "Location", "Roles");
        foreach (var (member, account) in members)
        {
            var rows = DescribeAccess(account, tenants)
                .Where(row => tenantFilter == null || row.OrganizationId == tenantFilter.Id)
                .ToList();

            if (rows.Count == 0)
                table.AddRow(Markup.Escape(member.DisplayName), "[grey]none[/]", "", "");

            foreach (var row in rows)
                table.AddRow(
                    Markup.Escape(member.DisplayName),
                    Markup.Escape(row.TenantName),
                    Markup.Escape(row.LocationName),
                    row.Roles.IsEmpty
                        ? "[grey]no roles (removed)[/]"
                        : Markup.Escape(AccessPlanner.FormatRoles(row.Roles))
                );
        }

        AnsiConsole.Write(table);
        return 0;
    }

    public async Task<int> AddAsync()
    {
        var tenants = await LoadTenantsAsync();
        var tenant = SelectTenant(tenants);
        var locations = SelectLocations(tenant);
        var members = await LoadAccountsAsync(SelectMembers("add"));
        var roles = SelectRoles(tenant);

        var plan = AccessPlanner.PlanAdd(tenant, locations, members, roles);
        await ConfirmAndApplyAsync(plan, tenant);
        return 0;
    }

    public async Task<int> RemoveAsync()
    {
        var tenants = await LoadTenantsAsync();
        var tenant = SelectTenant(tenants);
        var locations = SelectLocations(tenant);
        var members = await LoadAccountsAsync(SelectMembers("remove"));

        var plan = AccessPlanner.PlanRemove(tenant, locations, members);
        await ConfirmAndApplyAsync(plan, tenant);
        return 0;
    }

    private async Task ConfirmAndApplyAsync(ImmutableList<AccessChange> plan, Tenant tenant)
    {
        PrintPlan(plan);

        var changes = plan.Where(change => change is not NoChange).ToImmutableList();
        if (changes.IsEmpty)
        {
            AnsiConsole.MarkupLine("[green]Nothing to change.[/]");
            return;
        }

        var stagedChanges = 0;
        foreach (var change in changes)
        {
            if (await TryStageAsync(change))
                stagedChanges++;
        }

        if (stage.Count == 0)
        {
            AnsiConsole.MarkupLine("[yellow]Nothing was written.[/]");
            return;
        }

        PrintStagedEvents(stage.Events, tenant);

        if (!Confirm(tenant, stagedChanges, stage.Count))
        {
            stage.Clear();
            AnsiConsole.MarkupLine("[yellow]Cancelled. Nothing was written.[/]");
            return;
        }

        await WriteStagedEventsAsync();

        AnsiConsole.MarkupLine(
            storage.IsLocal
                ? "[yellow]Restart the local API so it reloads accounts: it keeps them in memory until it restarts.[/]"
                : "[yellow]Restart the production API (App Service) so it reloads accounts: it keeps them in memory until it restarts.[/]"
        );
    }

    // Core rejects a change it does not allow, such as removing the last OrganizationAdministrator
    // of a location, by throwing before it appends anything. Report it and go on with the rest.
    private async Task<bool> TryStageAsync(AccessChange change)
    {
        var stagedBefore = stage.Count;
        try
        {
            await executor.ApplyAsync(change);
            return true;
        }
        catch (InvalidOperationException exception)
        {
            var target =
                $"{change.Member.DisplayName} @ {change.Tenant.Name} / {change.Location.Name}";
            if (stage.Count == stagedBefore)
            {
                AnsiConsole.MarkupLineInterpolated(
                    $"[red]skipped[/] {target}: {exception.Message}"
                );
                return false;
            }

            // A rejection partway through a change leaves the earlier events of that change in
            // the resources' in-memory models, so the rest of the plan can't be trusted.
            stage.Clear();
            throw new UserFacingException(
                $"{target} was rejected partway through: {exception.Message} Nothing was written."
            );
        }
    }

    private async Task WriteStagedEventsAsync()
    {
        var events = stage.Events;
        stage.Clear();

        var written = 0;
        try
        {
            foreach (var stagedEvent in events)
            {
                await stagedEvent.WriteAsync();
                written++;
            }
        }
        catch (Exception exception)
        {
            throw new UserFacingException(
                $"Writing failed after {written} of {events.Count} line(s); the rest were not written. "
                    + $"Next unwritten line goes to {events[written].BlobName}. {exception.Message}"
            );
        }

        AnsiConsole.MarkupLineInterpolated(
            $"[green]Wrote {written} line(s) to {events.Select(e => e.BlobName).Distinct().Count()} blob(s).[/]"
        );
    }

    // Groups the lines by blob, in the order each blob is first written.
    private static void PrintStagedEvents(ImmutableList<StagedEvent> events, Tenant tenant)
    {
        AnsiConsole.WriteLine();
        AnsiConsole.MarkupLineInterpolated(
            $"[bold]Lines to append[/] ({events.Count} in {events.Select(e => e.BlobName).Distinct().Count()} blob(s)):"
        );

        foreach (var blob in events.GroupBy(stagedEvent => stagedEvent.BlobName))
        {
            var first = blob.First();
            AnsiConsole.WriteLine();
            AnsiConsole.MarkupLineInterpolated(
                $"[bold]{blob.Key}[/] [grey]({DescribeScope(first, tenant)})[/]"
            );
            foreach (var stagedEvent in blob)
                WriteUnwrapped($"+ {stagedEvent.Line}");
        }

        AnsiConsole.WriteLine();
    }

    // Spectre wraps long lines by inserting line breaks, which would split a JSON line when it is
    // copied. Write it raw and let the terminal wrap it.
    private static void WriteUnwrapped(string line)
    {
        var useColor = AnsiConsole.Profile.Capabilities.Ansi;
        Console.WriteLine(useColor ? $"\u001b[32m{line}\u001b[0m" : line);
    }

    private static string DescribeScope(StagedEvent stagedEvent, Tenant tenant) =>
        stagedEvent.OrganizationId == Guid.Empty
            ? "global accounts log"
            : $"{tenant.Name} / {tenant.FindLocation(stagedEvent.LocationId)?.Name ?? stagedEvent.LocationId.ToString()}";

    private bool Confirm(Tenant tenant, int changeCount, int lineCount)
    {
        if (options.Yes)
            return true;

        RequireInteractive("--yes to confirm");

        var target = storage.IsLocal ? "[green]LOCAL[/]" : "[red bold]PRODUCTION[/]";
        AnsiConsole.MarkupLine($"Target: {target} {Markup.Escape(storage.Description)}");

        return AnsiConsole.Confirm(
            $"Write {changeCount} change(s), {lineCount} line(s), to [bold]{Markup.Escape(tenant.Name)}[/]?",
            defaultValue: false
        );
    }

    private static void PrintPlan(ImmutableList<AccessChange> plan)
    {
        var table = new Table().AddColumns("Member", "Location", "Change");
        foreach (var change in plan)
            table.AddRow(
                Markup.Escape(change.Member.DisplayName),
                Markup.Escape(change.Location.Name),
                change switch
                {
                    GrantNewAccess grant =>
                        $"[green]create person + family, link account, grant {Markup.Escape(AccessPlanner.FormatRoles(grant.Roles))}[/]",
                    SetRoles setRoles =>
                        $"[yellow]roles: {Markup.Escape(AccessPlanner.FormatRoles(setRoles.CurrentRoles))} -> {Markup.Escape(AccessPlanner.FormatRoles(setRoles.NewRoles))}[/]",
                    NoChange noChange => $"[grey]no change ({Markup.Escape(noChange.Reason)})[/]",
                    _ => change.GetType().Name,
                }
            );

        AnsiConsole.Write(table);
    }

    private static IEnumerable<(
        Guid OrganizationId,
        string TenantName,
        string LocationName,
        ImmutableList<string> Roles
    )> DescribeAccess(Account? account, ImmutableList<Tenant> tenants) =>
        (account?.Organizations ?? [])
            .SelectMany(organization =>
                organization.Locations.Select(location =>
                {
                    var tenant = tenants.SingleOrDefault(tenant =>
                        tenant.Id == organization.OrganizationId
                    );
                    return (
                        organization.OrganizationId,
                        tenant?.Name ?? organization.OrganizationId.ToString(),
                        tenant?.FindLocation(location.LocationId)?.Name
                            ?? location.LocationId.ToString(),
                        location.Roles
                    );
                })
            )
            .OrderBy(row => row.Item2)
            .ThenBy(row => row.Item3);

    private async Task<ImmutableList<Tenant>> LoadTenantsAsync()
    {
        var tenants = await AnsiConsole
            .Status()
            .StartAsync(
                $"Reading tenants from {storage.Description}...",
                _ => catalog.ListTenantsAsync()
            );

        return tenants.IsEmpty
            ? throw new UserFacingException($"No tenants found in {storage.Description}.")
            : tenants;
    }

    private Task<ImmutableList<(TeamMember Member, Account? Account)>> LoadAccountsAsync(
        IEnumerable<TeamMember> members
    ) =>
        AnsiConsole
            .Status()
            .StartAsync(
                "Reading accounts...",
                async _ =>
                    (
                        await Task.WhenAll(
                            members.Select(async member =>
                                (member, await executor.GetAccountAsync(member))
                            )
                        )
                    ).ToImmutableList()
            );

    private Tenant SelectTenant(ImmutableList<Tenant> tenants)
    {
        if (options.Tenant != null)
            return TenantSelection.Match(tenants, options.Tenant);

        RequireInteractive("--tenant");
        return AnsiConsole.Prompt(
            new SelectionPrompt<Tenant>()
                .Title("Which [green]tenant[/]?")
                .PageSize(20)
                .EnableSearch()
                .UseConverter(tenant => Markup.Escape(tenant.Name))
                .AddChoices(tenants)
        );
    }

    private ImmutableList<TenantLocation> SelectLocations(Tenant tenant)
    {
        if (tenant.Locations.IsEmpty)
            throw new UserFacingException($"Tenant '{tenant.Name}' has no locations.");

        if (!options.Locations.IsEmpty)
            return TenantSelection.MatchLocations(tenant, options.Locations);

        if (tenant.Locations.Count == 1)
            return tenant.Locations;

        RequireInteractive("--location");
        return AnsiConsole
            .Prompt(
                new MultiSelectionPrompt<TenantLocation>()
                    .Title($"Which [green]locations[/] of {Markup.Escape(tenant.Name)}?")
                    .UseConverter(location => Markup.Escape(location.Name))
                    .AddChoices(tenant.Locations)
            )
            .ToImmutableList();
    }

    private ImmutableList<TeamMember> SelectMembers(string verb)
    {
        if (!options.Members.IsEmpty)
            return MatchMembers(options.Members);

        RequireInteractive("--member");
        var prompt = new MultiSelectionPrompt<TeamMember>()
            .Title($"Which team members to [green]{verb}[/]?")
            .UseConverter(member => Markup.Escape($"{member.DisplayName} ({member.Key})"))
            .AddChoices(config.Team);
        prompt.Select(config.OperatorMember);
        return AnsiConsole.Prompt(prompt).ToImmutableList();
    }

    private IEnumerable<TeamMember> SelectedMembersOrAll() =>
        options.Members.IsEmpty ? config.Team : MatchMembers(options.Members);

    private ImmutableList<TeamMember> MatchMembers(ImmutableList<string> keys) =>
        keys.SelectMany(key =>
                key switch
                {
                    "all" => config.Team,
                    "me" => [config.OperatorMember],
                    _ =>
                    [
                        config.Team.SingleOrDefault(member =>
                            string.Equals(member.Key, key, StringComparison.OrdinalIgnoreCase)
                        )
                            ?? throw new UserFacingException(
                                $"No team member with key '{key}'. Keys: {string.Join(", ", config.Team.Select(member => member.Key))}."
                            ),
                    ],
                }
            )
            .Distinct()
            .ToImmutableList();

    private ImmutableList<string> SelectRoles(Tenant tenant)
    {
        var requested = options.Roles.IsEmpty ? null : options.Roles;
        var unknown = requested?.FirstOrDefault(role => !tenant.Roles.Contains(role));
        if (unknown != null)
            throw new UserFacingException(
                $"Tenant '{tenant.Name}' has no role '{unknown}'. Roles: {string.Join(", ", tenant.Roles)}."
            );
        if (requested != null)
            return requested;

        var defaults = config.RolesToGrantByDefault.Where(tenant.Roles.Contains).ToImmutableList();
        if (CanPrompt)
        {
            var prompt = new MultiSelectionPrompt<string>()
                .Title("Which [green]roles[/] to grant?")
                .Required()
                .UseConverter(Markup.Escape)
                .AddChoices(tenant.Roles);
            foreach (var role in defaults)
                prompt.Select(role);
            return AnsiConsole.Prompt(prompt).ToImmutableList();
        }

        return defaults.IsEmpty
            ? throw new UserFacingException(
                "None of the default roles exist in this tenant; pass --role."
            )
            : defaults;
    }

    private static bool CanPrompt =>
        !Console.IsInputRedirected
        && AnsiConsole.Profile.Capabilities.Interactive
        && AnsiConsole.Profile.Capabilities.Ansi;

    private static void RequireInteractive(string option)
    {
        if (!CanPrompt)
            throw new UserFacingException(
                $"Pass {option}: this terminal can't show interactive prompts."
            );
    }
}
