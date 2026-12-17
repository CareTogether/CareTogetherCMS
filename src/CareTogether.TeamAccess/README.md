# ct-team-access

A command-line tool for the CareTogether team to give themselves (and each other) access to a
tenant, and to take it away again, without hand-editing blobs.

It replaces the manual routine of creating a family record, appending to `AccountsEventLog`, and
appending to `PersonAccessEventLog`. It writes through the same `CareTogether.Core` resources the
API uses, so every change is an ordinary appended domain event. No existing blob is rewritten.

## What `add` does, per member and location

If the member has never been in that location, it creates the same records the API creates when
an administrator adds a new location (`ConfigurationController.PutLocationDefinition`):

1. `CreatePerson` with the member's name and work email (DirectoryEventLog)
2. `CreateFamily` with that person as the only adult (DirectoryEventLog)
3. `ActivateVolunteerFamily` (ApprovalsEventLog)
4. `ChangePersonRoles` with the chosen roles (PersonAccessEventLog)
5. `LinkPersonToAcccount` from the member's user ID to the new person (AccountsEventLog)

If the member is already linked to a person there, it only changes their roles (step 4), so
running `add` again never creates duplicate families.

## What `remove` does

It sets the member's roles in the chosen locations to none (`ChangePersonRoles` with an empty
list). The person, family, and account link stay. A later `add` restores the roles on the same
person.

## Two things to know

- **Restart the API after a change.** The API loads accounts and person access into memory once
  and does not reload them, so a change is visible only after the App Service restarts.
- **One organization per user.** The API signs a user into only the first organization their
  account is linked to (`TenantUserClaimsTransformation`), and that order is not stable. Because
  `remove` keeps the link, a member linked to two tenants may only get access to one of them.
  `status` and `add` print a warning when this applies.

## Setup

1. Copy `team-access.example.json` to `~/.config/caretogether/team-access.json`, or point
   `--config` / `$CT_TEAM_ACCESS_CONFIG` at another path. Keep it out of the repository.
2. Fill in each team member. `userId` is the member's sign-in user ID (the object ID of their
   user in the identity provider), the same ID already used in `AccountsEventLog`.
3. Set `operator` to your own key. Your user ID is recorded as the acting user on every event.
4. Point the tool at the API's **immutable** storage account:
   - `storage.accountName` uses your `az login` session. You need the Storage Blob Data
     Contributor role on the account.
   - Or pass a connection string through `$CT_TEAM_ACCESS_STORAGE_CONNECTION_STRING` (keeps it
     out of the config file and shell history), `--connection-string`, or
     `storage.connectionString`.
   - `--azurite` targets local Azurite (`UseDevelopmentStorage=true`).

## Usage

Run it from the repository root, or build once and call the DLL.

```bash
dotnet run --project src/CareTogether.TeamAccess -- tenants
dotnet run --project src/CareTogether.TeamAccess -- status
dotnet run --project src/CareTogether.TeamAccess -- add
dotnet run --project src/CareTogether.TeamAccess -- remove
```

Anything you leave out is asked interactively: pick a tenant (type to search), its locations,
the team members, and the roles. The tool then shows the planned changes and asks before
writing. Production targets are labelled in red.

Everything can also be passed as options, for scripts:

```bash
dotnet run --project src/CareTogether.TeamAccess -- \
  add --tenant "<part of the tenant name>" --location all --member me,sam \
  --role OrganizationAdministrator --yes
```

| Option | Meaning |
| --- | --- |
| `--tenant <id\|name>` | Organization ID, or a unique part of its name |
| `--location <id\|name>` | Location(s): repeat, comma-separate, or `all` |
| `--member <key>` | Team member key(s), `me` (the operator), or `all` |
| `--role <name>` | Roles to grant on `add` (default: `defaultRoles`) |
| `--yes`, `-y` | Skip the confirmation prompt |

## Trying it locally

Do not point it at the Azurite instance your local API uses if you care about that data. Start a
separate one instead:

```bash
azurite --location /tmp/ct-azurite --blobPort 20000 --queuePort 20001 --tablePort 20002
```

Then use a connection string with `BlobEndpoint=http://127.0.0.1:20000/devstoreaccount1`.
