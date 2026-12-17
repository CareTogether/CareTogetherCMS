import { SnoozeOutlined } from '@mui/icons-material';
import { IconButton, Tooltip } from '@mui/material';

export function DashboardSnoozeButton({
  title,
  onClick,
}: {
  title: string;
  onClick: () => void;
}) {
  return (
    <Tooltip describeChild title={<span className="ph-unmask">Snooze</span>}>
      <IconButton
        aria-label={`Snooze ${title}`}
        onClick={onClick}
        sx={{ width: { xs: 44, sm: 40 }, height: { xs: 44, sm: 40 } }}
      >
        <SnoozeOutlined fontSize="small" />
      </IconButton>
    </Tooltip>
  );
}
