import { Children, useId, useState, type ReactNode } from 'react';
import { Box, Button, List } from '@mui/material';

// Shows the first `initialVisibleCount` rows, then a "Show N more" toggle
// below the list so the page stays the only scroll container.
export function ShowMoreList({
  initialVisibleCount = 5,
  children,
}: {
  initialVisibleCount?: number;
  children?: ReactNode;
}) {
  const listId = useId();
  const [expanded, setExpanded] = useState(false);
  const items = Children.toArray(children);
  const hiddenCount = items.length - initialVisibleCount;

  return (
    <>
      <List id={listId} disablePadding>
        {expanded ? items : items.slice(0, initialVisibleCount)}
      </List>
      {hiddenCount > 0 && (
        <Box sx={{ px: 2, py: 1 }}>
          <Button
            size="small"
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={() => setExpanded((show) => !show)}
          >
            <span className="ph-unmask">
              {expanded ? 'Show fewer' : `Show ${hiddenCount} more`}
            </span>
          </Button>
        </Box>
      )}
    </>
  );
}
