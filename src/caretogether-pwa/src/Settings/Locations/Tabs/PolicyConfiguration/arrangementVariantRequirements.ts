import type { RecurrencePolicy } from '../../../../GeneratedClient.ts';
import {
  matrixChildCarePhrase,
  matrixScheduleKinds,
  matrixStagePhrase,
  recurrenceDelayLabel,
} from './matrixSchedule.ts';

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
