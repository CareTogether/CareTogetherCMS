using System;
using System.Collections.Generic;
using System.Collections.Immutable;
using System.Linq;
using System.Threading.Tasks;
using JsonPolymorph;
using Newtonsoft.Json;
using NJsonSchema.Annotations;

namespace CareTogether.Resources.Policies
{
    public sealed record OrganizationConfiguration(
        string OrganizationName,
        ImmutableList<LocationConfiguration> Locations,
        ImmutableList<RoleDefinition> Roles,
        ImmutableList<string> CommunityRoles,
        ImmutableList<string>? ReferralCloseReasons,
        ImmutableList<string>? CaseCloseReasons
    )
    {
        public ImmutableList<OrganizationCategory> OrganizationCategories { get; init; } = [];
    }

    public sealed record OrganizationCategory(Guid Id, string Name);

    public sealed record LocationConfiguration(
        Guid? Id,
        string Name,
        ImmutableList<string> Ethnicities,
        ImmutableList<string> AdultFamilyRelationships,
        ImmutableList<string>? ArrangementReasons,
        ImmutableList<SourcePhoneNumberConfiguration> SmsSourcePhoneNumbers,
        ImmutableList<AccessLevel>? AccessLevels,
        TimeZoneInfo? timeZone = null
    );

    public sealed record SourcePhoneNumberConfiguration(
        string SourcePhoneNumber,
        string Description
    );

    public sealed record RoleDefinition(
        string RoleName,
        bool? IsProtected,
        ImmutableList<ContextualPermissionSet> PermissionSets
    );

    public sealed record ContextualPermissionSet(
        PermissionContext Context,
        ImmutableList<Permission> Permissions
    );

    [JsonHierarchyBase]
    public abstract partial record PermissionContext();

    public sealed record GlobalPermissionContext() : PermissionContext();

    public sealed record OwnFamilyPermissionContext() : PermissionContext();

    public sealed record AllVolunteerFamiliesPermissionContext() : PermissionContext();

    public sealed record AllPartneringFamiliesPermissionContext() : PermissionContext();

    public sealed record AssignedFunctionsInReferralPartneringFamilyPermissionContext(
        bool? WhenReferralIsOpen,
        ImmutableList<string>? WhenOwnFunctionIsIn
    ) : PermissionContext();

    public sealed record OwnReferralAssigneeFamiliesPermissionContext(
        bool? WhenReferralIsOpen,
        ImmutableList<string>? WhenAssigneeFunctionIsIn
    ) : PermissionContext();

    public sealed record AssignedFunctionsInReferralCoAssigneeFamiliesPermissionContext(
        bool? WhenReferralIsOpen,
        ImmutableList<string>? WhenOwnFunctionIsIn,
        ImmutableList<string>? WhenAssigneeFunctionIsIn
    ) : PermissionContext();

    public sealed record AssignedVolunteerInV1ReferralPermissionContext(
        bool? WhenReferralIsOpen,
        ImmutableList<string>? WhenAssignmentRoleIsIn
    ) : PermissionContext();

    public sealed record AssignedVolunteerInV1CasePermissionContext(
        bool? WhenCaseIsOpen,
        ImmutableList<string>? WhenAssignmentRoleIsIn
    ) : PermissionContext();

    public sealed record CommunityMemberPermissionContext(
        ImmutableList<string>? WhenOwnCommunityRoleIsIn
    ) : PermissionContext();

    public sealed record CommunityCoMemberFamiliesPermissionContext(
        ImmutableList<string>? WhenOwnCommunityRoleIsIn
    ) : PermissionContext();

    public sealed record CommunityCoMemberFamiliesAssignedFunctionsInReferralPartneringFamilyPermissionContext(
        ImmutableList<string>? WhenOwnCommunityRoleIsIn
    ) : PermissionContext();

    public sealed record CommunityCoMemberFamiliesAssignedFunctionsInReferralCoAssignedFamiliesPermissionContext(
        ImmutableList<string>? WhenOwnCommunityRoleIsIn
    ) : PermissionContext();

    public sealed record UserAccessConfiguration(ImmutableList<UserLocationRoles> LocationRoles);

    public sealed record UserLocationRoles(
        Guid LocationId,
        Guid PersonId,
        ImmutableList<string> RoleNames
    );

    public sealed record OrganizationSecrets(string ApiKey);

    public sealed record EffectiveLocationPolicy(
        IReadOnlyDictionary<string, ActionRequirement> ActionDefinitions,
        ImmutableList<CustomField> CustomFamilyFields,
        V1CasePolicy ReferralPolicy,
        VolunteerPolicy VolunteerPolicy
    )
    {
        public OrganizationApprovalPolicy OrganizationApprovalPolicy { get; init; } =
            OrganizationApprovalPolicy.Empty;

        public FamilyMemberCustomFieldPolicy CustomFields { get; init; } =
            FamilyMemberCustomFieldPolicy.Empty;

        public V1ReferralPolicy V1ReferralPolicy { get; init; } =
            new(ImmutableList<FunctionAssignmentPolicy>.Empty);
    };

    public sealed record FamilyMemberCustomFieldPolicy(
        FamilyMemberCustomFields PartneringFamily,
        FamilyMemberCustomFields VolunteerFamily
    )
    {
        public static FamilyMemberCustomFieldPolicy Empty { get; } =
            new(FamilyMemberCustomFields.Empty, FamilyMemberCustomFields.Empty);
    }

    public sealed record FamilyMemberCustomFields(
        ImmutableList<CustomField> Adult,
        ImmutableList<CustomField> Child
    )
    {
        public static FamilyMemberCustomFields Empty { get; } =
            new(ImmutableList<CustomField>.Empty, ImmutableList<CustomField>.Empty);
    }

    public enum DocumentLinkRequirement
    {
        None,
        Allowed,
        Required,
    }

    public enum NoteEntryRequirement
    {
        None,
        Allowed,
        Required,
    }

    public sealed record ActionRequirement(
        DocumentLinkRequirement DocumentLink,
        NoteEntryRequirement NoteEntry,
        string? Instructions,
        Uri? InfoLink,
        TimeSpan? Validity,
        string? CanView,
        string? CanEdit,
        ImmutableList<string>? AlternateNames
    );

    public sealed record AccessLevel(
        Guid? Id,
        string Name,
        string[] OrganizationRoles,
        string[] ApprovalRoles
    );

    public sealed record RequirementDefinition(string ActionName, bool IsRequired);

    public sealed record V1CasePolicy(
        ImmutableList<RequirementDefinition>? IntakeRequirements,
        ImmutableList<CustomField> CustomFields,
        ImmutableList<ArrangementPolicy> ArrangementPolicies,
        ImmutableList<FunctionPolicy>? FunctionPolicies
    )
    {
        public ImmutableList<RequirementDefinition> IntakeRequirements { get; init; } =
            IntakeRequirements ?? [];

        public ImmutableList<FunctionAssignmentPolicy> FunctionAssignmentPolicies { get; init; } =
            ImmutableList<FunctionAssignmentPolicy>.Empty;
    };

    public sealed record V1ReferralPolicy(
        ImmutableList<FunctionAssignmentPolicy> FunctionAssignmentPolicies
    );

    public sealed record FunctionAssignmentPolicy(
        string AssignmentRole,
        FunctionAssignmentEligibility Eligibility
    );

    public sealed record FunctionAssignmentEligibility(
        ImmutableList<string> EligibleLocationRoles,
        ImmutableList<string> EligibleIndividualVolunteerRoles,
        ImmutableList<string> EligibleVolunteerFamilyRoles,
        ImmutableList<Guid> EligiblePeople
    );

    public sealed record CustomField(
        string Name,
        CustomFieldType Type,
        CustomFieldValidation? Validation,
        ImmutableList<string>? ValidValues,
        string? GroupingKey
    );

    public enum CustomFieldType
    {
        Boolean,
        String,
        StringArray,
        DateOnly,
        DateTime,
    }

    public enum CustomFieldValidation
    {
        SuggestOnly,
    }

    public sealed record ArrangementPolicy(
        string ArrangementType,
        ChildInvolvement ChildInvolvement,
        ImmutableList<ArrangementFunction> ArrangementFunctions,
        ImmutableList<RequirementDefinition>? RequiredSetupActions = null,
        ImmutableList<MonitoringRequirement>? RequiredMonitoringActions = null,
        ImmutableList<RequirementDefinition>? RequiredCloseoutActions = null,
        DateTime? SupersededAtUtc = null,
        ImmutableList<ArrangementPolicyVersion>? PolicyVersions = null
    )
    {
        public ImmutableList<RequirementDefinition> RequiredSetupActions { get; init; } =
            RequiredSetupActions ?? [];

        public ImmutableList<MonitoringRequirement> RequiredMonitoringActions { get; init; } =
            MonitoringRequirements.Valid(RequiredMonitoringActions);

        public ImmutableList<RequirementDefinition> RequiredCloseoutActions { get; init; } =
            RequiredCloseoutActions ?? [];

        [JsonProperty, JsonSchemaIgnore]
        private ImmutableList<MonitoringRequirement>? RequiredMonitoringActionsNew
        {
            init =>
                RequiredMonitoringActions = MonitoringRequirements.WithPreviousKey(
                    RequiredMonitoringActions,
                    value
                );
        }
    };

    public sealed record ArrangementPolicyVersion(
        string Version,
        DateTime? SupersededAtUtc,
        ChildInvolvement ChildInvolvement,
        ImmutableList<ArrangementFunction> ArrangementFunctions,
        ImmutableList<RequirementDefinition>? RequiredSetupActions = null,
        ImmutableList<MonitoringRequirement>? RequiredMonitoringActions = null,
        ImmutableList<RequirementDefinition>? RequiredCloseoutActions = null
    )
    {
        public ImmutableList<RequirementDefinition> RequiredSetupActions { get; init; } =
            RequiredSetupActions ?? [];

        public ImmutableList<MonitoringRequirement> RequiredMonitoringActions { get; init; } =
            MonitoringRequirements.Valid(RequiredMonitoringActions);

        public ImmutableList<RequirementDefinition> RequiredCloseoutActions { get; init; } =
            RequiredCloseoutActions ?? [];

        [JsonProperty, JsonSchemaIgnore]
        private ImmutableList<MonitoringRequirement>? RequiredMonitoringActionsNew
        {
            init =>
                RequiredMonitoringActions = MonitoringRequirements.WithPreviousKey(
                    RequiredMonitoringActions,
                    value
                );
        }
    };

    public enum ChildInvolvement
    {
        ChildHousing,
        DaytimeChildCareOnly,
        NoChildInvolvement,
        ChildOrAdultInvolvement,
    };

    public sealed record MonitoringRequirement(
        RequirementDefinition Action,
        RecurrencePolicy Recurrence
    );

    // Policies saved before the monitoring requirements were renamed keep them under
    // "RequiredMonitoringActionsNew", next to a "RequiredMonitoringActions" key in the old
    // format, whose entries have no Action. Reading both keys keeps those policies intact
    // until they are saved again in the current format.
    internal static class MonitoringRequirements
    {
        public static ImmutableList<MonitoringRequirement> Valid(
            ImmutableList<MonitoringRequirement>? requirements
        ) =>
            (requirements ?? [])
                .Where(requirement => requirement.Action is not null)
                .ToImmutableList();

        public static ImmutableList<MonitoringRequirement> WithPreviousKey(
            ImmutableList<MonitoringRequirement> current,
            ImmutableList<MonitoringRequirement>? previousKey
        ) => current.AddRange(Valid(previousKey));
    }

    public enum FunctionRequirement
    {
        ZeroOrMore,
        ExactlyOne,
        OneOrMore,
    };

    public sealed record ArrangementFunction(
        string FunctionName,
        FunctionRequirement Requirement,
        ImmutableList<string>? EligibleIndividualVolunteerRoles,
        ImmutableList<string>? EligibleVolunteerFamilyRoles,
        ImmutableList<Guid>? EligiblePeople,
        ImmutableList<ArrangementFunctionVariant> Variants
    );

    public sealed record ArrangementFunctionVariant(
        string VariantName,
        ImmutableList<RequirementDefinition>? RequiredSetupActions,
        ImmutableList<MonitoringRequirement>? RequiredMonitoringActions,
        ImmutableList<RequirementDefinition>? RequiredCloseoutActions
    )
    {
        public ImmutableList<RequirementDefinition> RequiredSetupActions { get; init; } =
            RequiredSetupActions ?? [];

        public ImmutableList<MonitoringRequirement> RequiredMonitoringActions { get; init; } =
            MonitoringRequirements.Valid(RequiredMonitoringActions);

        public ImmutableList<RequirementDefinition> RequiredCloseoutActions { get; init; } =
            RequiredCloseoutActions ?? [];

        [JsonProperty, JsonSchemaIgnore]
        private ImmutableList<MonitoringRequirement>? RequiredMonitoringActionsNew
        {
            init =>
                RequiredMonitoringActions = MonitoringRequirements.WithPreviousKey(
                    RequiredMonitoringActions,
                    value
                );
        }
    };

    [JsonHierarchyBase]
    public abstract partial record RecurrencePolicy();

    public sealed record OneTimeRecurrencePolicy(TimeSpan? Delay) : RecurrencePolicy;

    public sealed record DurationStagesRecurrencePolicy(ImmutableList<RecurrencePolicyStage> Stages)
        : RecurrencePolicy;

    public sealed record DurationStagesPerChildLocationRecurrencePolicy(
        ImmutableList<RecurrencePolicyStage> Stages
    ) : RecurrencePolicy;

    public sealed record ChildCareOccurrenceBasedRecurrencePolicy(
        TimeSpan Delay,
        int Frequency,
        int InitialSkipCount,
        bool Positive
    ) : RecurrencePolicy;

    public sealed record RecurrencePolicyStage(TimeSpan Delay, int? MaxOccurrences);

    public sealed record FunctionPolicy(string FunctionName, FunctionEligibility Eligibility);

    public sealed record FunctionEligibility(
        ImmutableList<string> EligibleIndividualVolunteerRoles,
        ImmutableList<string> EligibleVolunteerFamilyRoles,
        ImmutableList<Guid> EligiblePeople
    );

    public sealed record VolunteerPolicy(
        ImmutableDictionary<string, VolunteerRolePolicy> VolunteerRoles,
        ImmutableDictionary<string, VolunteerFamilyRolePolicy> VolunteerFamilyRoles,
        ImmutableList<CustomField>? CustomFields = null
    );

    public sealed record OrganizationApprovalPolicy(
        ImmutableDictionary<string, OrganizationRolePolicy> OrganizationRoles
    )
    {
        public static OrganizationApprovalPolicy Empty { get; } =
            new(ImmutableDictionary<string, OrganizationRolePolicy>.Empty);
    }

    public sealed record OrganizationRolePolicy(
        string OrganizationRoleType,
        ImmutableList<OrganizationRolePolicyVersion> PolicyVersions
    );

    public sealed record OrganizationRolePolicyVersion(
        string Version,
        DateTime? SupersededAtUtc,
        ImmutableList<OrganizationApprovalRequirement> Requirements
    );

    public sealed record OrganizationApprovalRequirement(RequirementStage Stage, string ActionName);

    public sealed record VolunteerRolePolicy(
        string VolunteerRoleType,
        ImmutableList<VolunteerRolePolicyVersion> PolicyVersions
    );

    public sealed record VolunteerRolePolicyVersion(
        string Version,
        DateTime? SupersededAtUtc,
        ImmutableList<VolunteerApprovalRequirement> Requirements
    );

    public sealed record VolunteerFamilyRolePolicy(
        string VolunteerFamilyRoleType,
        ImmutableList<VolunteerFamilyRolePolicyVersion> PolicyVersions
    );

    public sealed record VolunteerFamilyRolePolicyVersion(
        string Version,
        DateTime? SupersededAtUtc,
        ImmutableList<VolunteerFamilyApprovalRequirement> Requirements
    );

    public sealed record VolunteerApprovalRequirement(
        RequirementStage Stage,
        string ActionName,
        bool? IsRequired = null
    );

    public enum RequirementStage
    {
        Application,
        Approval,
        Onboarding,
    }

    public sealed record VolunteerFamilyApprovalRequirement(
        RequirementStage Stage,
        string ActionName,
        VolunteerFamilyRequirementScope Scope,
        bool? IsRequired = null
    );

    public enum VolunteerFamilyRequirementScope
    {
        OncePerFamily,
        AllAdultsInTheFamily,
        AllParticipatingAdultsInTheFamily,
    };

    /// <summary>
    /// The <see cref="IPoliciesResource"/> is responsible for the configuration aspects of CareTogether.
    /// An organization can be comprised of multiple locations or chapters, each of which may implement
    /// policies that can inherit from the organization's base policies as well as global or regional policies.
    /// </summary>
    public interface IPoliciesResource
    {
        Task<OrganizationConfiguration> GetConfigurationAsync(Guid organizationId);

        Task<OrganizationConfiguration> UpsertRoleDefinitionAsync(
            Guid organizationId,
            string roleName,
            RoleDefinition role
        );

        Task<OrganizationConfiguration> DeleteRoleDefinitionAsync(
            Guid organizationId,
            string roleName
        );

        Task<(
            OrganizationConfiguration OrganizationConfiguration,
            LocationConfiguration LocationConfiguration
        )> UpsertLocationDefinitionAsync(
            Guid organizationId,
            LocationConfiguration locationConfiguration
        );

        Task<OrganizationConfiguration> UpsertOrganizationConfigurationAsync(
            Guid organizationId,
            ImmutableList<string>? referralCloseReasons,
            ImmutableList<string>? caseCloseReasons
        );

        Task<OrganizationConfiguration> UpsertOrganizationCategoryAsync(
            Guid organizationId,
            OrganizationCategory category
        );

        Task<OrganizationConfiguration> DeleteOrganizationCategoryAsync(
            Guid organizationId,
            Guid categoryId
        );

        Task<EffectiveLocationPolicy> UpsertEffectiveLocationPolicyAsync(
            Guid organizationId,
            Guid locationId,
            EffectiveLocationPolicy EffectiveLocationPolicy
        );

        Task<PolicyValidationResult> ValidateEffectiveLocationPolicyAsync(
            Guid organizationId,
            EffectiveLocationPolicy policy
        );

        Task<OrganizationSecrets> GetOrganizationSecretsAsync(Guid organizationId);

        Task<EffectiveLocationPolicy> GetCurrentPolicy(Guid organizationId, Guid locationId);
    }
}
