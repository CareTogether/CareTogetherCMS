using System.Collections.Immutable;
using System.Reflection;
using System.Text.Json;

namespace CareTogether.TeamAccess;

public sealed record TeamMember(
    string Key,
    string FirstName,
    string LastName,
    string Email,
    Guid UserId
)
{
    public string DisplayName => $"{FirstName} {LastName}";
}

public sealed record StorageSettings(string? AccountName, string? ConnectionString);

/// <summary>
/// Local, never-committed settings: who the team is, which storage account holds the tenants,
/// and which team member is running the tool (recorded as the acting user on every event).
/// </summary>
public sealed record TeamAccessConfig(
    StorageSettings? Storage,
    string Operator,
    ImmutableList<string>? DefaultRoles,
    ImmutableList<TeamMember> Team
)
{
    public const string ConfigPathEnvironmentVariable = "CT_TEAM_ACCESS_CONFIG";

    // team-access.json next to the project's source files (git-ignored there), so it sits with the
    // tool however it is started. The build records the project folder in the assembly.
    public static string DefaultPath =>
        Path.Combine(
            typeof(TeamAccessConfig)
                .Assembly.GetCustomAttributes<AssemblyMetadataAttribute>()
                .SingleOrDefault(attribute => attribute.Key == "ProjectDirectory")
                ?.Value
                ?? AppContext.BaseDirectory,
            "team-access.json"
        );

    public TeamMember OperatorMember =>
        Team.SingleOrDefault(member => member.Key == Operator)
        ?? throw new InvalidOperationException(
            $"The operator '{Operator}' is not one of the team members in the config file."
        );

    public ImmutableList<string> RolesToGrantByDefault =>
        DefaultRoles is { Count: > 0 }
            ? DefaultRoles
            : [SystemConstants.ORGANIZATION_ADMINISTRATOR];

    public static TeamAccessConfig Load(string? explicitPath)
    {
        var path =
            explicitPath
            ?? Environment.GetEnvironmentVariable(ConfigPathEnvironmentVariable)
            ?? DefaultPath;

        if (!File.Exists(path))
            throw new UserFacingException(
                $"Config file not found at '{path}'. Copy team-access.example.json there "
                    + $"(or pass --config / set {ConfigPathEnvironmentVariable}) and fill in your team."
            );

        var config = JsonSerializer.Deserialize<TeamAccessConfig>(
            File.ReadAllText(path),
            new JsonSerializerOptions(JsonSerializerDefaults.Web)
        );

        if (config == null || config.Team == null || config.Team.IsEmpty)
            throw new UserFacingException($"Config file '{path}' has no team members.");

        var duplicateKey = config
            .Team.GroupBy(member => member.Key)
            .FirstOrDefault(group => group.Count() > 1);
        if (duplicateKey != null)
            throw new UserFacingException($"Team member key '{duplicateKey.Key}' is duplicated.");

        _ = config.OperatorMember;
        return config;
    }
}

public sealed class UserFacingException(string message) : Exception(message);
