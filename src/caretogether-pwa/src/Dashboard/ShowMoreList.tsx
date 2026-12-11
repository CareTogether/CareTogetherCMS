import { type ReactNode } from 'react';
import { Box, Button, List } from '@mui/material';
import { useShowMore, type ShowMore } from './useShowMore';

export function ShowMoreButton({
  listId,
  expanded,
  hiddenCount,
  toggle,
}: Omit<ShowMore, 'visibleItems'>) {
  return (
    <Button
      size="small"
      aria-expanded={expanded}
      aria-controls={listId}
      onClick={toggle}
      sx={(theme) => ({
        [theme.breakpoints.down('sm')]: { minHeight: 44 },
      })}
    >
      <span className="ph-unmask">
        {expanded ? 'Show fewer' : `Show ${hiddenCount} more`}
      </span>
    </Button>
  );
}

export function ShowMoreList({
  initialVisibleCount,
  children,
}: {
  initialVisibleCount?: number;
  children?: ReactNode;
}) {
  const showMore = useShowMore(children, initialVisibleCount);

  return (
    <>
      <List id={showMore.listId} disablePadding>
        {showMore.visibleItems}
      </List>
      {showMore.hiddenCount > 0 && (
        <Box sx={{ px: 2, py: 1 }}>
          <ShowMoreButton {...showMore} />
        </Box>
      )}
    </>
  );
}
