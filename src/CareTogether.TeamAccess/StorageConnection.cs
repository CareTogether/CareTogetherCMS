using Azure.Identity;
using Azure.Storage.Blobs;

namespace CareTogether.TeamAccess;

/// <summary>
/// The tool writes only to the API's *immutable* storage account: it holds the accounts,
/// person access, directory, approvals and configuration blobs.
/// </summary>
public sealed record StorageConnection(BlobServiceClient Client, string Description, bool IsLocal)
{
    public const string ConnectionStringEnvironmentVariable =
        "CT_TEAM_ACCESS_STORAGE_CONNECTION_STRING";

    private const string AzuriteConnectionString = "UseDevelopmentStorage=true";

    public static StorageConnection Resolve(CliOptions options, StorageSettings? settings)
    {
        if (options.Azurite)
            return FromConnectionString(AzuriteConnectionString);

        var connectionString =
            options.ConnectionString
            ?? Environment.GetEnvironmentVariable(ConnectionStringEnvironmentVariable)
            ?? settings?.ConnectionString;
        if (!string.IsNullOrWhiteSpace(connectionString))
            return FromConnectionString(connectionString);

        var accountName = options.AccountName ?? settings?.AccountName;
        if (string.IsNullOrWhiteSpace(accountName))
            throw new UserFacingException(
                "No storage configured. Set storage.accountName in the config file, pass "
                    + $"--account-name or --connection-string, set {ConnectionStringEnvironmentVariable}, "
                    + "or use --azurite for local development."
            );

        // Uses your `az login` session; it needs the Storage Blob Data Contributor role on the account.
        var client = new BlobServiceClient(
            new Uri($"https://{accountName}.blob.core.windows.net"),
            new AzureCliCredential()
        );
        return new StorageConnection(client, $"storage account '{accountName}' (az login)", false);
    }

    private static StorageConnection FromConnectionString(string connectionString)
    {
        var client = new BlobServiceClient(connectionString);
        var isLocal =
            connectionString.StartsWith(AzuriteConnectionString, StringComparison.OrdinalIgnoreCase)
            || client.Uri.Host is "127.0.0.1" or "localhost";
        var description = isLocal
            ? $"local Azurite ({client.Uri})"
            : $"storage account '{client.AccountName}'";
        return new StorageConnection(client, description, isLocal);
    }
}
