import { useMemo } from 'react';
import { Box, IconButton, Tooltip, Typography } from '@mui/material';
import { Edit as EditIcon } from '@mui/icons-material';
import { FunctionAssignmentPolicy, V1Case } from '../GeneratedClient';
import { useFunctionAssignmentsViewModel } from '../FunctionAssignments/useFunctionAssignmentsViewModel';
import { assignmentNamesForRole } from '../FunctionAssignments/assignmentRoleColumns';

type FunctionAssignmentFieldV2Props = {
  v1Case: V1Case;
  assignmentRole: string;
  policy?: FunctionAssignmentPolicy;
  canEdit: boolean;
  onEdit: (caseId: string, role: string, initialChoice: string | null) => void;
};

export function FunctionAssignmentFieldV2({
  v1Case,
  assignmentRole,
  policy,
  canEdit,
  onEdit,
}: FunctionAssignmentFieldV2Props) {
  const policies = useMemo(() => (policy ? [policy] : []), [policy]);
  const canEditRole = canEdit && policy !== undefined && Boolean(v1Case.id);
  const editorTitle = `Edit ${assignmentRole}`;
  // Restrict both inputs: the shared editor also includes assigned roles
  // that are not in its policy list.
  const assignments = useMemo(
    () =>
      (v1Case.assignedIndividualVolunteers ?? []).filter(
        (assignment) => assignment.assignmentRole === assignmentRole
      ),
    [v1Case.assignedIndividualVolunteers, assignmentRole]
  );
  const { assignedVolunteerRows, peopleById } = useFunctionAssignmentsViewModel(
    {
      assignments,
      policies,
    }
  );
  const name = assignmentNamesForRole(
    assignments,
    assignmentRole,
    (personId) => peopleById.get(personId)?.person
  );

  return (
    <Box role="group" aria-label={assignmentRole}>
      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ fontWeight: 600 }}
      >
        {assignmentRole}
      </Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Typography>{name || 'Not assigned'}</Typography>
        {canEditRole && (
          <Tooltip enterDelay={800} title={editorTitle}>
            <IconButton
              size="small"
              aria-label={editorTitle}
              onClick={() => {
                if (v1Case.id)
                  onEdit(
                    v1Case.id,
                    assignmentRole,
                    assignedVolunteerRows[0]?.assignedVolunteers[0]?.personId ??
                      null
                  );
              }}
              sx={{ height: 44, width: 44 }}
            >
              <EditIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Box>
    </Box>
  );
}
