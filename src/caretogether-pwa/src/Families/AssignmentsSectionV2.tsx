import Grid from '../Generic/GridLegacyCompat';
import { Typography } from '@mui/material';
import { CombinedFamilyInfo } from '../GeneratedClient';
import {
  useFamilyLookup,
  usePersonAndFamilyLookup,
} from '../Model/DirectoryModel';
import { useMemo, useState } from 'react';
import { usePartneringFamilies } from '../Model/V1CasesModel';
import { useAppNavigate } from '../Hooks/useAppNavigate';
import {
  VolunteerAssignmentsDataGridV2,
  type AssignmentView,
} from './VolunteerAssignmentsDataGridV2';
import {
  allArrangements,
  buildVolunteerAssignmentRowsV2,
} from './volunteerAssignmentViewModel';
import { familyNameString } from './FamilyName';
import { personNameString } from './PersonName';

interface AssignmentsSectionProps {
  family: CombinedFamilyInfo;
  hideTitle?: boolean;
}

export function AssignmentsSection({
  family,
  hideTitle = false,
}: AssignmentsSectionProps) {
  const personAndFamilyLookup = usePersonAndFamilyLookup();
  const familyLookup = useFamilyLookup();
  const partneringFamilies = usePartneringFamilies();
  const navigate = useAppNavigate();
  const [viewOverride, setViewOverride] = useState<AssignmentView | null>(null);

  const assignments = useMemo(
    () => family.volunteerFamilyInfo?.assignments ?? [],
    [family.volunteerFamilyInfo?.assignments]
  );

  const assignmentRows = useMemo(
    () =>
      buildVolunteerAssignmentRowsV2({
        assignments,
        childFamilyIdForAssignment: (assignment) =>
          partneringFamilies.find(
            (fam) =>
              fam.partneringFamilyInfo &&
              allArrangements(fam.partneringFamilyInfo).some(
                (entry) => entry.arrangement.id === assignment.id
              )
          )?.family?.id,
        familyLabel: (familyId) => {
          const matchedFamily = familyLookup(familyId);
          return matchedFamily ? familyNameString(matchedFamily) : undefined;
        },
        personLabel: (personId) => {
          const personInfo = personId ? personAndFamilyLookup(personId) : null;
          return personInfo?.person
            ? personNameString(personInfo.person)
            : undefined;
        },
      }),
    [assignments, familyLookup, partneringFamilies, personAndFamilyLookup]
  );

  if (assignments.length === 0) return null;

  return (
    <Grid item xs={12}>
      {!hideTitle && (
        <Typography variant="h3" sx={{ marginBottom: 2 }}>
          Assignments
        </Typography>
      )}
      <VolunteerAssignmentsDataGridV2
        filterScopeId={family.family?.id}
        rows={assignmentRows}
        viewOverride={viewOverride}
        onViewOverrideChange={setViewOverride}
        onRowClick={(row) => {
          if (row.childFamilyId) navigate.family(row.childFamilyId);
        }}
      />
    </Grid>
  );
}
