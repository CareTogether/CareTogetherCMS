using System.Collections.Immutable;

namespace CareTogether.TeamAccess;

public sealed record CliOptions(
    string? Command,
    string? ConfigPath,
    bool Azurite,
    string? ConnectionString,
    string? AccountName,
    string? Tenant,
    ImmutableList<string> Locations,
    ImmutableList<string> Members,
    ImmutableList<string> Roles,
    bool Yes,
    bool Help
)
{
    private static readonly ImmutableHashSet<string> Flags =
    [
        "--azurite",
        "--yes",
        "-y",
        "--help",
        "-h",
    ];

    public static CliOptions Parse(string[] args)
    {
        var values = new Dictionary<string, List<string>>();
        var flags = new HashSet<string>();
        string? command = null;

        for (var index = 0; index < args.Length; index++)
        {
            var arg = args[index];

            if (Flags.Contains(arg))
            {
                flags.Add(arg);
                continue;
            }

            if (!arg.StartsWith("--"))
            {
                if (command != null)
                    throw new UserFacingException($"Unexpected argument '{arg}'.");
                command = arg;
                continue;
            }

            if (index + 1 >= args.Length)
                throw new UserFacingException($"Option '{arg}' needs a value.");

            index++;
            if (!values.TryGetValue(arg, out var list))
                values[arg] = list = [];
            list.Add(args[index]);
        }

        string? Single(string name) => values.TryGetValue(name, out var list) ? list.Last() : null;
        ImmutableList<string> Many(string name) =>
            values.TryGetValue(name, out var list)
                ? list.SelectMany(value =>
                        value.Split(
                            ',',
                            StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries
                        )
                    )
                    .ToImmutableList()
                : [];

        var known = new[]
        {
            "--config",
            "--connection-string",
            "--account-name",
            "--tenant",
            "--location",
            "--member",
            "--role",
        };
        var unknown = values.Keys.Except(known).FirstOrDefault();
        if (unknown != null)
            throw new UserFacingException($"Unknown option '{unknown}'.");

        return new CliOptions(
            command,
            Single("--config"),
            flags.Contains("--azurite"),
            Single("--connection-string"),
            Single("--account-name"),
            Single("--tenant"),
            Many("--location"),
            Many("--member"),
            Many("--role"),
            flags.Contains("--yes") || flags.Contains("-y"),
            flags.Contains("--help") || flags.Contains("-h")
        );
    }
}
