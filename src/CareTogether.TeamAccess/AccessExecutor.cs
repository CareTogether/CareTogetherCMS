using System.Collections.Immutable;
using Azure.Storage.Blobs;
using CareTogether.Resources.Accounts;
using CareTogether.Resources.Approvals;
using CareTogether.Resources.Directory;
using CareTogether.Utilities.EventLog;
using CareTogether.Utilities.FileStore;

namespace CareTogether.TeamAccess;

/// <summary>
/// Applies planned changes through the same Core resources the API uses, so every write is a
/// regular, appended domain event (DirectoryEventLog, ApprovalsEventLog, PersonAccessEventLog,
/// AccountsEventLog) and no existing blob is ever rewritten. Appends go to the EventStage first;
/// nothing reaches storage until the stage is written.
/// </summary>
public sealed class AccessExecutor
{
    private readonly IAccountsResource accounts;
    private readonly IDirectoryResource directory;
    private readonly IApprovalsResource approvals;
    private readonly Guid operatorUserId;

    public AccessExecutor(
        BlobServiceClient immutableBlobServiceClient,
        Guid operatorUserId,
        EventStage stage
    )
    {
        IEventLog<T> Log<T>(string logType) =>
            new StagedEventLog<T>(
                new AppendBlobEventLog<T>(immutableBlobServiceClient, logType),
                logType,
                stage
            );

        accounts = new AccountsResource(
            Log<AccountEvent>("AccountsEventLog"),
            Log<PersonAccessEvent>("PersonAccessEventLog")
        );
        directory = new DirectoryResource(
            Log<DirectoryEvent>("DirectoryEventLog"),
            new BlobFileStore(immutableBlobServiceClient, "Uploads")
        );
        approvals = new ApprovalsResource(Log<ApprovalEvent>("ApprovalsEventLog"));
        this.operatorUserId = operatorUserId;
    }

    public Task<Account?> GetAccountAsync(TeamMember member) =>
        accounts.TryGetUserAccountAsync(member.UserId);

    public Task ApplyAsync(AccessChange change) =>
        change switch
        {
            GrantNewAccess grant => GrantNewAccessAsync(grant),
            SetRoles setRoles => SetRolesAsync(
                setRoles.Tenant.Id,
                setRoles.Location.Id,
                setRoles.PersonId,
                setRoles.NewRoles
            ),
            NoChange => Task.CompletedTask,
            _ => throw new NotImplementedException(change.GetType().Name),
        };

    // Same sequence the API uses when it copies an administrator into a new location
    // (ConfigurationController.PutLocationDefinition): person, family, activate as a volunteer
    // family, grant roles, then link the user account to the new person.
    private async Task GrantNewAccessAsync(GrantNewAccess grant)
    {
        var organizationId = grant.Tenant.Id;
        var locationId = grant.Location.Id;
        var personId = Guid.NewGuid();
        var familyId = Guid.NewGuid();
        var emailAddressId = Guid.NewGuid();

        await directory.ExecutePersonCommandAsync(
            organizationId,
            locationId,
            new CreatePerson(
                personId,
                grant.Member.FirstName,
                grant.Member.LastName,
                Gender: null,
                Age: null,
                Ethnicity: null,
                Addresses: [],
                CurrentAddressId: null,
                PhoneNumbers: [],
                PreferredPhoneNumberId: null,
                EmailAddresses:
                [
                    new EmailAddress(emailAddressId, grant.Member.Email, EmailAddressType.Work),
                ],
                PreferredEmailAddressId: emailAddressId,
                Concerns: null,
                Notes: null
            ),
            operatorUserId
        );

        await directory.ExecuteFamilyCommandAsync(
            organizationId,
            locationId,
            new CreateFamily(
                familyId,
                personId,
                [(personId, new FamilyAdultRelationshipInfo(null, true))],
                [],
                []
            ),
            operatorUserId
        );

        await approvals.ExecuteVolunteerFamilyCommandAsync(
            organizationId,
            locationId,
            new ActivateVolunteerFamily(familyId),
            operatorUserId
        );

        await SetRolesAsync(organizationId, locationId, personId, grant.Roles);

        await accounts.ExecuteAccountCommandAsync(
            new LinkPersonToAcccount(grant.Member.UserId, organizationId, locationId, personId),
            operatorUserId
        );
    }

    private Task SetRolesAsync(
        Guid organizationId,
        Guid locationId,
        Guid personId,
        ImmutableList<string> roles
    ) =>
        accounts.ExecutePersonAccessCommandAsync(
            organizationId,
            locationId,
            new ChangePersonRoles(personId, roles),
            operatorUserId
        );
}
