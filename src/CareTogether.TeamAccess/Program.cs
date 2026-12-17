using CareTogether.TeamAccess;
using Spectre.Console;

const string Usage = """
    ct-team-access: add or remove CareTogether team members in tenants.

    Commands
      tenants                 List tenants (organizations) and their locations.
      status                  Show where each team member has access.
      add                     Give team members access to a tenant.
      remove                  Take team members' roles away in a tenant.

    Options (anything left out is asked interactively)
      --tenant <id|name>      Tenant, by organization ID or part of its name.
      --location <id|name>    Location(s); repeat, comma-separate, or 'all'.
      --member <key>          Team member key(s) from the config; 'me' or 'all'.
      --role <name>           Role(s) to grant on add (default: config defaultRoles).
      --yes, -y               Skip the confirmation prompt.

    Storage (default: storage.accountName in the config, with your az login)
      --azurite               Use local Azurite (UseDevelopmentStorage=true).
      --connection-string <s> Immutable storage connection string.
      --account-name <name>   Immutable storage account name (az login).
      --config <path>         Config file (default ~/.config/caretogether/team-access.json,
                              or $CT_TEAM_ACCESS_CONFIG).
    """;

try
{
    var options = CliOptions.Parse(args);

    if (options.Help || options.Command == null)
    {
        Console.WriteLine(Usage);
        return options.Help ? 0 : 1;
    }

    var config = TeamAccessConfig.Load(options.ConfigPath);
    var storage = StorageConnection.Resolve(options, config.Storage);
    var commands = new TeamAccessCommands(options, config, storage);

    return options.Command switch
    {
        "tenants" => await commands.TenantsAsync(),
        "status" => await commands.StatusAsync(),
        "add" => await commands.AddAsync(),
        "remove" => await commands.RemoveAsync(),
        _ => throw new UserFacingException(
            $"Unknown command '{options.Command}'. Run with --help to see the commands."
        ),
    };
}
catch (UserFacingException exception)
{
    AnsiConsole.MarkupLineInterpolated($"[red]{exception.Message}[/]");
    return 1;
}
