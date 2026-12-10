import type { ActionPhaseResolution } from './casePolicyActionPhases.ts';

/** The matrix's Phase values, in the order rows are listed: an arrangement's phases first. */
export const matrixPhaseSections = [
  'Setup',
  'Monitoring',
  'Closeout',
  'Conflicting phases',
  'Unclear phase',
  'Not used',
] as const;

export type MatrixPhaseSection = (typeof matrixPhaseSections)[number];

/** An action's Phase value, from the phase it has across the location. */
export function matrixPhaseSection(
  resolution: ActionPhaseResolution | undefined
): MatrixPhaseSection {
  if (!resolution || resolution.status === 'unused') return 'Not used';
  if (resolution.status === 'single' && resolution.phase)
    return resolution.phase;
  return resolution.status === 'conflict'
    ? 'Conflicting phases'
    : 'Unclear phase';
}

export function compareMatrixPhaseSections(left: string, right: string) {
  const rank = (section: string) => {
    const index = matrixPhaseSections.indexOf(section as MatrixPhaseSection);
    return index < 0 ? matrixPhaseSections.length : index;
  };
  return rank(left) - rank(right);
}

/** Orders rows by phase, keeping their order within each phase. */
export function sortByMatrixPhaseSection<R extends { phase: string }>(
  rows: readonly R[]
): R[] {
  return rows
    .map((row, index) => ({ row, index }))
    .sort(
      (left, right) =>
        compareMatrixPhaseSections(left.row.phase, right.row.phase) ||
        left.index - right.index
    )
    .map(({ row }) => row);
}
