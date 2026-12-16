import {
  Check as CheckIcon,
  DeleteForever as DeleteForeverIcon,
  Edit as EditIcon,
} from '@mui/icons-material';
import {
  Button,
  Chip,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import type {
  GridColDef,
  GridListViewColDef,
  GridSortModel,
} from '@mui/x-data-grid-premium';
import { format } from 'date-fns';
import { useFeatureFlagEnabled } from 'posthog-js/react';
import { useMemo, useState, type ReactNode } from 'react';
import type { RecentNoteActionKind } from '../Families/useRecentFamilyNoteActions';
import {
  FAMILY_SCREEN_V2_EARLY_ACCESS_FEATURE_FLAG,
  REFERRALS_FEATURE_FLAG,
} from '../featureFlags';
import { useAppNavigate, type AppNavigate } from '../Hooks/useAppNavigate';
import { useLocationConfiguration } from '../Model/ConfigurationModel';
import {
  useFamilyLookup,
  useNoteAuthorLookup,
  useUserLookup,
} from '../Model/DirectoryModel';
import {
  CalendarDate,
  CellText,
  DashboardRowSnoozeAction,
  ReturnTime,
  type DashboardRowSnoozeActions,
} from './DashboardGridParts';
import { DashboardNoteDialog } from './DashboardNoteReviewSection';
import { DashboardWorkGrid } from './DashboardWorkGrid';
import {
  calendarDateColumn,
  returnsColumn,
  snoozeActionColumn,
} from './dashboardGridColumns';
import {
  calendarDateValue,
  noteGridRows,
  waitingLabel,
  type NoteGridRow,
  type NoteTarget,
} from './dashboardGridRows';
import type { NoteReviewSource } from './dashboardNoteReview';
import { noteReviewPanel } from './dashboardPanels';
import type { DashboardPreferences } from './dashboardPreferences';
import { snoozeWakeTimes, type DashboardNoteWork } from './dashboardWork';
import { useDashboardGridSnooze } from './useDashboardGridSnooze';
import { noteKey, type ReviewNote } from './useDashboardNoteReview';
import type { DashboardWork } from './useDashboardWork';

type NoteSource = DashboardPreferences['noteReviewSource'];

type NoteSelection = { key: string; action: RecentNoteActionKind };

type NoteActionHandlers = {
  referralsEnabled: boolean;
  snooze: DashboardRowSnoozeActions;
  onAction: (item: ReviewNote, action: RecentNoteActionKind) => void;
};

const activeHiddenFields = ['wakeAt'];
const snoozedHiddenFields: string[] = [];
const defaultSortModel: GridSortModel = [
  { field: 'waitingDays', sort: 'desc' },
];
const snoozeMessages = {
  snoozed: 'Note snoozed.',
  returned: 'Note returned to the dashboard.',
};
const sourceLabels: Record<NoteReviewSource, string> = {
  family: 'Family',
  referral: 'Referral',
};
const actionLabels: Record<RecentNoteActionKind, string> = {
  delete: 'Delete',
  edit: 'Edit',
  approve: 'Approve',
};
const actionIcons: Record<RecentNoteActionKind, ReactNode> = {
  delete: <DeleteForeverIcon />,
  edit: <EditIcon />,
  approve: <CheckIcon />,
};

function noteTitle({ subject, noteDate }: NoteGridRow) {
  if (!noteDate) return `note for ${subject}`;

  const date = format(calendarDateValue(noteDate), 'MMM d, yyyy');
  return `note for ${subject}, ${date}`;
}

function SourceChip({ source }: { source: NoteReviewSource }) {
  return (
    <Chip
      size="small"
      variant="outlined"
      label={<span className="ph-unmask">{sourceLabels[source]}</span>}
    />
  );
}

function NoteDateCaption({ row }: { row: NoteGridRow }) {
  if (row.noteDate === undefined || row.waitingDays === undefined) return null;

  return (
    <Typography variant="caption" color="text.secondary">
      <CalendarDate date={row.noteDate} /> · {waitingLabel(row.waitingDays)}
    </Typography>
  );
}

function NoteActionButton({
  action,
  row,
  onAction,
}: {
  action: RecentNoteActionKind;
  row: NoteGridRow;
  onAction: NoteActionHandlers['onAction'];
}) {
  const label = actionLabels[action];
  return (
    <Button
      size="small"
      variant={action === 'approve' ? 'contained' : 'text'}
      color={action === 'delete' ? 'error' : 'primary'}
      startIcon={actionIcons[action]}
      aria-label={`${label} ${noteTitle(row)}`}
      onClick={() => onAction(row.item, action)}
      sx={{ minHeight: { xs: 44, sm: 'auto' }, flexShrink: 0 }}
    >
      <span className="ph-unmask">{label}</span>
    </Button>
  );
}

function NoteActions({
  row,
  handlers,
}: {
  row: NoteGridRow;
  handlers: NoteActionHandlers;
}) {
  const snoozeAction = (
    <DashboardRowSnoozeAction
      title={noteTitle(row)}
      snoozeToken={row.snoozeToken}
      wakeAt={row.wakeAt}
      actions={handlers.snooze}
    />
  );
  if (row.wakeAt !== undefined) return snoozeAction;
  if (row.source === 'referral' && !handlers.referralsEnabled) return null;

  const { canDelete, canEdit } = row.item;
  const button = (action: RecentNoteActionKind) => (
    <NoteActionButton action={action} row={row} onAction={handlers.onAction} />
  );
  return (
    <Stack
      direction="row"
      spacing={0.5}
      useFlexGap
      sx={{
        alignItems: 'center',
        justifyContent: { xs: 'flex-start', sm: 'flex-end' },
        flexWrap: 'wrap',
      }}
    >
      {canDelete && button('delete')}
      {canEdit && button('edit')}
      {button('approve')}
      {snoozeAction}
    </Stack>
  );
}

function noteColumns(handlers: NoteActionHandlers): GridColDef<NoteGridRow>[] {
  return [
    {
      field: 'preview',
      headerName: 'Note',
      flex: 1.6,
      minWidth: 200,
      renderCell: ({ value }) => <CellText>{value}</CellText>,
    },
    {
      field: 'subject',
      headerName: 'Family',
      flex: 1,
      minWidth: 150,
      renderCell: ({ value }) => <CellText>{value}</CellText>,
    },
    {
      field: 'source',
      headerName: 'Source',
      width: 104,
      valueGetter: (_value, row) => sourceLabels[row.source],
      renderCell: ({ row }) => <SourceChip source={row.source} />,
    },
    {
      field: 'authorName',
      headerName: 'Author',
      flex: 0.8,
      minWidth: 130,
      renderCell: ({ value }) => <CellText>{value}</CellText>,
    },
    calendarDateColumn<NoteGridRow>('noteDate', 'Date', (row) => row.noteDate),
    {
      field: 'waitingDays',
      headerName: 'Waiting',
      type: 'number',
      width: 100,
      align: 'left',
      headerAlign: 'left',
      valueFormatter: (value) =>
        typeof value === 'number' ? waitingLabel(value) : '',
      renderCell: ({ formattedValue }) => <CellText>{formattedValue}</CellText>,
    },
    returnsColumn<NoteGridRow>(),
    {
      ...snoozeActionColumn<NoteGridRow>(handlers.snooze, noteTitle),
      width: 340,
      renderCell: ({ row }) => <NoteActions row={row} handlers={handlers} />,
    },
  ];
}

function NoteListItem({
  row,
  handlers,
}: {
  row: NoteGridRow;
  handlers: NoteActionHandlers;
}) {
  return (
    <Stack spacing={0.75} sx={{ width: '100%', whiteSpace: 'normal' }}>
      <Typography
        variant="body2"
        sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}
      >
        {row.subject}
      </Typography>
      {row.preview && (
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{
            display: '-webkit-box',
            overflow: 'hidden',
            overflowWrap: 'anywhere',
            WebkitBoxOrient: 'vertical',
            WebkitLineClamp: 2,
          }}
        >
          {row.preview}
        </Typography>
      )}
      <Stack
        direction="row"
        spacing={1}
        useFlexGap
        sx={{ alignItems: 'center', flexWrap: 'wrap' }}
      >
        <SourceChip source={row.source} />
        <NoteDateCaption row={row} />
      </Stack>
      {row.wakeAt !== undefined && (
        <Typography variant="caption" color="text.secondary">
          <span className="ph-unmask">Returns</span>{' '}
          <ReturnTime wakeAt={row.wakeAt} />
        </Typography>
      )}
      <NoteActions row={row} handlers={handlers} />
    </Stack>
  );
}

function noteListColumn(
  handlers: NoteActionHandlers
): GridListViewColDef<NoteGridRow> {
  return {
    field: 'noteListItem',
    renderCell: ({ row }) => <NoteListItem row={row} handlers={handlers} />,
  };
}

function NoteSourceFilter({
  value,
  notes,
  onChange,
}: {
  value: NoteSource;
  notes: readonly ReviewNote[];
  onChange: (source: NoteSource) => void;
}) {
  const familyCount = notes.filter(({ source }) => source === 'family').length;
  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      value={value}
      aria-label="Filter notes awaiting review by source"
      onChange={(_, next: NoteSource | null) => {
        if (next) onChange(next);
      }}
      sx={{
        flexWrap: 'wrap',
        '& .MuiToggleButton-root': {
          textTransform: 'none',
          minHeight: { xs: 44, sm: 'auto' },
          fontVariantNumeric: 'tabular-nums',
        },
      }}
    >
      <ToggleButton value="all">
        <span className="ph-unmask">All notes</span>&nbsp;({notes.length})
      </ToggleButton>
      <ToggleButton value="family">
        <span className="ph-unmask">Families</span>&nbsp;({familyCount})
      </ToggleButton>
      <ToggleButton value="referral">
        <span className="ph-unmask">Referrals</span>&nbsp;(
        {notes.length - familyCount})
      </ToggleButton>
    </ToggleButtonGroup>
  );
}

function notesEmptyState(snoozedCount: number, hasNotes: boolean) {
  if (snoozedCount > 0) {
    return {
      title: 'No active notes in this view',
      message: 'Snoozed notes are under Show snoozed.',
    };
  }
  if (hasNotes) {
    return {
      title: 'No notes for this source',
      message: 'Choose another source to see notes awaiting review.',
    };
  }

  return {
    title: noteReviewPanel.emptyTitle,
    message: noteReviewPanel.emptyMessage,
  };
}

function selectedNoteAction(
  notes: DashboardNoteWork,
  selection: NoteSelection | undefined,
  referralsEnabled: boolean
) {
  if (!selection) return undefined;

  const { key, action } = selection;
  const items = [...notes.active, ...notes.snoozed.map(({ item }) => item)];
  const match = items.find(
    (item) =>
      noteKey(item) === key &&
      (item.source === 'family' || referralsEnabled) &&
      (action !== 'edit' || item.canEdit) &&
      (action !== 'delete' || item.canDelete)
  );
  return match && { item: match, action };
}

function openDashboardNote(
  navigate: AppNavigate,
  target: NoteTarget | undefined,
  familyV2: boolean
) {
  if (!target) return;
  if (target.kind === 'referral') {
    navigate.referral(target.referralId);
    return;
  }
  navigate.family(target.familyId, familyV2 ? { section: 'notes' } : undefined);
}

export function DashboardNotesGrid({ work }: { work: DashboardWork }) {
  const {
    notes,
    today,
    preferences,
    updatePreferences,
    snoozeScope,
    refreshSnoozes,
  } = work;
  const familyLookup = useFamilyLookup();
  const noteAuthor = useNoteAuthorLookup();
  const userLookup = useUserLookup();
  const timeZone = useLocationConfiguration()?.timeZone?.id;
  const navigate = useAppNavigate();
  const familyV2 =
    useFeatureFlagEnabled(FAMILY_SCREEN_V2_EARLY_ACCESS_FEATURE_FLAG) === true;
  const referralsEnabled =
    useFeatureFlagEnabled(REFERRALS_FEATURE_FLAG) === true;
  const [selection, setSelection] = useState<NoteSelection>();

  const context = useMemo(
    () => ({
      today,
      timeZone,
      familyV2,
      referralsEnabled,
      lookups: { family: familyLookup, noteAuthor, user: userLookup },
    }),
    [
      today,
      timeZone,
      familyV2,
      referralsEnabled,
      familyLookup,
      noteAuthor,
      userLookup,
    ]
  );
  const activeRows = useMemo(
    () => noteGridRows(notes.visible, context),
    [notes.visible, context]
  );
  const snoozedRows = useMemo(
    () =>
      noteGridRows(
        notes.snoozed.map(({ item }) => item),
        context,
        snoozeWakeTimes(notes.snoozed)
      ),
    [notes.snoozed, context]
  );

  const { showingSnoozed, actions, snoozedToggle, overlays } =
    useDashboardGridSnooze({
      activeRows,
      snoozedCount: snoozedRows.length,
      snoozeScope,
      refreshSnoozes,
      messages: snoozeMessages,
    });
  const handlers = useMemo<NoteActionHandlers>(
    () => ({
      referralsEnabled,
      snooze: actions,
      onAction: (item, action) => setSelection({ key: noteKey(item), action }),
    }),
    [referralsEnabled, actions]
  );
  const columns = useMemo(() => noteColumns(handlers), [handlers]);
  const listViewColumn = useMemo(() => noteListColumn(handlers), [handlers]);
  const selected = selectedNoteAction(notes, selection, referralsEnabled);

  return (
    <>
      <DashboardWorkGrid
        namespace="dashboardNotes"
        label={
          showingSnoozed
            ? 'Snoozed notes awaiting review'
            : 'Notes awaiting review'
        }
        rows={showingSnoozed ? snoozedRows : activeRows}
        columns={columns}
        listViewColumn={listViewColumn}
        defaultSortModel={defaultSortModel}
        hiddenFields={showingSnoozed ? snoozedHiddenFields : activeHiddenFields}
        showingSnoozed={showingSnoozed}
        toolbarExtras={
          <>
            <NoteSourceFilter
              value={preferences.noteReviewSource}
              notes={notes.active}
              onChange={(noteReviewSource) =>
                updatePreferences({ noteReviewSource })
              }
            />
            {snoozedToggle}
          </>
        }
        emptyState={notesEmptyState(snoozedRows.length, notes.hasNotes)}
        onOpenRow={(row) => openDashboardNote(navigate, row.target, familyV2)}
      />
      {selected && (
        <DashboardNoteDialog
          item={selected.item}
          action={selected.action}
          familyV2={familyV2}
          onClose={() => setSelection(undefined)}
        />
      )}
      {overlays}
    </>
  );
}
