import type {
  ArrangementFunctionVariant,
  RecurrencePolicy,
} from '../../../../GeneratedClient.ts';
import type { RequirementPhase } from './arrangementRequirementRows.ts';
import {
  matrixChildCarePhrase,
  matrixScheduleKinds,
  matrixStagePhrase,
  recurrenceDelayLabel,
} from './matrixSchedule.ts';

export type VariantRequirementRow = {
  id: string;
  actionName: string;
  isRequired: boolean;
  source: 'Current' | 'Legacy' | 'Stored compatibility';
  recurrence?: RecurrencePolicy;
};

export function variantRequirementRows(
  variant: ArrangementFunctionVariant,
  phase: RequirementPhase
): VariantRequirementRow[] {
  type Contribution = Pick<
    VariantRequirementRow,
    'actionName' | 'isRequired' | 'recurrence'
  >;
  const current: Contribution[] =
    phase === 'Monitoring'
      ? (variant.requiredMonitoringActionsNew ?? []).map((item) => ({
          ...item.action,
          recurrence: item.recurrence,
        }))
      : phase === 'Setup'
        ? (variant.requiredSetupActions ?? [])
        : (variant.requiredCloseoutActions ?? []);
  const legacy: Contribution[] =
    phase === 'Monitoring'
      ? (variant.requiredMonitoringActions ?? []).map((item) => ({
          actionName: item.actionName,
          isRequired: true,
          recurrence: item.recurrence,
        }))
      : (phase === 'Setup'
          ? (variant.requiredSetupActionNames ?? [])
          : (variant.requiredCloseoutActionNames ?? [])
        ).map((actionName) => ({ actionName, isRequired: true }));
  const compatibility: Contribution[] =
    phase === 'Monitoring'
      ? (variant.requiredMonitoringActions_PRE_MIGRATION ?? []).map((item) => ({
          ...item.action,
          recurrence: item.recurrence,
        }))
      : phase === 'Setup'
        ? (variant.requiredSetupActionNames_PRE_MIGRATION ?? [])
        : (variant.requiredCloseoutActionNames_PRE_MIGRATION ?? []);
  const signature = (item: Contribution) =>
    JSON.stringify([item.actionName, item.isRequired, item.recurrence]);
  const remaining = [...current, ...legacy].map(signature);
  const additionalCompatibility = compatibility.filter((item) => {
    const index = remaining.indexOf(signature(item));
    if (index < 0) return true;
    remaining.splice(index, 1);
    return false;
  });
  return (
    [
      ['Current', current],
      ['Legacy', legacy],
      ['Stored compatibility', additionalCompatibility],
    ] as const
  ).flatMap(([source, requirements]) =>
    requirements.map((item, index) => ({
      ...item,
      source,
      id: JSON.stringify([phase, source, index]),
    }))
  );
}

// Kept here for existing callers; it lives with the other schedule wording.
export { recurrenceDelayLabel } from './matrixSchedule.ts';

/** A schedule in the words the cell editor uses, one line per part. */
export function variantScheduleSummary(
  recurrence?: RecurrencePolicy
): string[] {
  if (!recurrence) return ['No schedule configured'];
  const data = recurrence.toJSON();
  const kind = matrixScheduleKinds.find(
    (item) => item.value === data.discriminator
  );
  switch (data.discriminator) {
    case 'OneTimeRecurrencePolicy':
      if (!data.delay) return ['Once, no deadline'];
      return recurrenceDelayLabel(data.delay) === '0 seconds'
        ? ['Once, due the day the arrangement starts']
        : [`Once, due ${recurrenceDelayLabel(data.delay)} after the start`];
    case 'DurationStagesRecurrencePolicy':
    case 'DurationStagesPerChildLocationRecurrencePolicy': {
      const stages: { delay?: string; maxOccurrences?: number | null }[] =
        data.stages ?? [];
      const phrases = stages.map((stage) =>
        matrixStagePhrase(stage.delay, stage.maxOccurrences)
      );
      return [
        kind!.label,
        ...(phrases.length === 1
          ? [capitalize(phrases[0])]
          : phrases.map((phrase, index) => `Stage ${index + 1}: ${phrase}`)),
      ];
    }
    case 'ChildCareOccurrenceBasedRecurrencePolicy': {
      const phrase = matrixChildCarePhrase(
        data.delay,
        data.frequency,
        data.initialSkipCount,
        data.positive
      );
      return [
        kind!.label,
        phrase ? `Due ${phrase}` : 'Stay pattern incomplete',
      ];
    }
    default:
      return ['This schedule cannot be summarized in the read-only viewer.'];
  }
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
