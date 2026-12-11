import {
  DataGridPremium,
  GridFilterInputDate,
  getGridDateOperators,
  useGridApiRef,
  type DataGridPremiumProps,
  type GridValidRowModel,
} from '@mui/x-data-grid-premium';
import { useMemo } from 'react';
import { DataGridFilterInputDate } from './DataGridFilterInputDate';
import { getCalendarDayFilterFn } from './dataGridDateFilterUtils';
import { useGridScrollMemory } from '../Hooks/useGridScrollMemory';

type PersistedFilterDataGridPremiumProps<R extends GridValidRowModel> =
  DataGridPremiumProps<R> & {
    filterModelRestored: boolean;
    filterModel: NonNullable<DataGridPremiumProps<R>['filterModel']>;
    onFilterModelChange: NonNullable<
      DataGridPremiumProps<R>['onFilterModelChange']
    >;
    /** Remembers the grid's scroll position under this key for back navigation. */
    scrollMemoryKey?: string;
  };

export function PersistedFilterDataGridPremium<R extends GridValidRowModel>({
  filterModelRestored,
  columns,
  filterDebounceMs,
  scrollMemoryKey,
  apiRef: externalApiRef,
  ...gridProps
}: PersistedFilterDataGridPremiumProps<R>) {
  const internalApiRef = useGridApiRef();
  const apiRef = externalApiRef ?? internalApiRef;
  useGridScrollMemory(
    apiRef,
    scrollMemoryKey,
    filterModelRestored && !gridProps.loading && !!gridProps.rows?.length
  );
  const pickerColumns = useMemo(
    () =>
      columns.map((column) => {
        if (column.type !== 'date' && column.type !== 'dateTime') return column;
        const operators =
          column.filterOperators ??
          getGridDateOperators(column.type === 'dateTime');
        if (
          !operators.some(
            (operator) => operator.InputComponent === GridFilterInputDate
          )
        )
          return column;
        return {
          ...column,
          filterOperators: operators.map((operator) =>
            operator.InputComponent === GridFilterInputDate
              ? {
                  ...operator,
                  getApplyFilterFn:
                    column.type === 'dateTime' && !column.filterOperators
                      ? getCalendarDayFilterFn
                      : operator.getApplyFilterFn,
                  InputComponent: DataGridFilterInputDate,
                  InputComponentProps: {
                    ...operator.InputComponentProps,
                    filterDebounceMs,
                  },
                }
              : operator
          ),
        };
      }),
    [columns, filterDebounceMs]
  );
  // MUI reads the quick filter's initial expanded state only when it mounts.
  return (
    <DataGridPremium
      key={filterModelRestored ? 'restored' : 'loading'}
      {...gridProps}
      apiRef={apiRef}
      columns={pickerColumns}
      filterDebounceMs={filterDebounceMs}
    />
  );
}
