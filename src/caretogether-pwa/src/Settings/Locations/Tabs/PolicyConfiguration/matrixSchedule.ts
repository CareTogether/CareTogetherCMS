export const matrixScheduleKinds = [
  {
    value: 'OneTimeRecurrencePolicy',
    label: 'Once',
    description:
      'Due one time, a set number of days after the arrangement starts.',
  },
  {
    value: 'DurationStagesRecurrencePolicy',
    label: 'Repeats during the arrangement',
    description:
      'Due again at regular intervals for as long as the arrangement is active. Stages let the interval change over time, for example weekly for the first month and monthly after that.',
  },
  {
    value: 'DurationStagesPerChildLocationRecurrencePolicy',
    label: 'Repeats while the child is with the family',
    description:
      'Like repeating during the arrangement, but time only counts while the child is placed with the assigned family.',
  },
  {
    value: 'ChildCareOccurrenceBasedRecurrencePolicy',
    label: 'When a child care stay starts',
    description:
      'Due within a set number of days of a stay starting: for every stay, or only some of them, such as every second stay.',
  },
] as const;

export function wholeScheduleDays(delay: unknown): number | undefined {
  if (typeof delay !== 'string') return undefined;
  const match = /^(?:(\d+)\.)?00:00:00(?:\.0{1,7})?$/.exec(delay);
  if (!match) return undefined;
  const days = Number(match[1] ?? 0);
  return Number.isSafeInteger(days) && days <= 10675199 ? days : undefined;
}

export function scheduleValidation(
  data: Record<string, unknown> | undefined
): string | undefined {
  if (!data) return 'A monitoring schedule is required.';
  if (!matrixScheduleKinds.some((item) => item.value === data.discriminator))
    return 'Unsupported recurrence type; read-only.';
  const staged =
    data.discriminator === 'DurationStagesRecurrencePolicy' ||
    data.discriminator === 'DurationStagesPerChildLocationRecurrencePolicy';
  const allowed = staged
    ? ['discriminator', 'stages']
    : data.discriminator === 'OneTimeRecurrencePolicy'
      ? ['discriminator', 'delay']
      : ['discriminator', 'delay', 'frequency', 'initialSkipCount', 'positive'];
  if (Object.keys(data).some((key) => !allowed.includes(key)))
    return 'Unrecognized schedule fields; read-only.';
  if (staged) {
    if (!Array.isArray(data.stages) || data.stages.length === 0)
      return 'Configure at least one stage.';
    for (const [index, stage] of data.stages.entries()) {
      if (
        !stage ||
        typeof stage !== 'object' ||
        Object.keys(stage).some(
          (key) => !['delay', 'maxOccurrences'].includes(key)
        )
      )
        return 'Unsupported stage structure; read-only.';
      const days = wholeScheduleDays(stage.delay);
      if (days === undefined || days < 1)
        return 'Stage intervals must be positive whole days. Other intervals are read-only.';
      if (
        stage.maxOccurrences != null &&
        (!Number.isSafeInteger(stage.maxOccurrences) ||
          stage.maxOccurrences < 0 ||
          stage.maxOccurrences > 2147483647)
      )
        return 'Occurrence limits must be nonnegative whole numbers.';
      if (stage.maxOccurrences == null && index !== data.stages.length - 1)
        return 'Only the last stage may have unlimited occurrences.';
    }
    return undefined;
  }
  if (
    !(data.discriminator === 'OneTimeRecurrencePolicy' && data.delay == null) &&
    wholeScheduleDays(data.delay) === undefined
  )
    return 'Evaluation uses whole days. Other delays are preserved read-only.';
  if (data.discriminator === 'ChildCareOccurrenceBasedRecurrencePolicy') {
    if (
      typeof data.frequency !== 'number' ||
      !Number.isSafeInteger(data.frequency) ||
      data.frequency < 1 ||
      data.frequency > 2147483647
    )
      return 'Frequency must be a positive whole number.';
    if (
      typeof data.initialSkipCount !== 'number' ||
      !Number.isSafeInteger(data.initialSkipCount) ||
      data.initialSkipCount < 0 ||
      data.initialSkipCount >= data.frequency
    )
      return 'Initial skip must be between zero and frequency minus one.';
    if (typeof data.positive !== 'boolean')
      return 'Choose matching or non-matching occurrences.';
  }
  return undefined;
}

export function defaultMatrixSchedule(
  kind = 'OneTimeRecurrencePolicy'
): Record<string, unknown> {
  if (
    kind === 'DurationStagesRecurrencePolicy' ||
    kind === 'DurationStagesPerChildLocationRecurrencePolicy'
  )
    return {
      discriminator: kind,
      stages: [{ delay: '1.00:00:00', maxOccurrences: null }],
    };
  if (kind === 'ChildCareOccurrenceBasedRecurrencePolicy')
    return {
      discriminator: kind,
      delay: '1.00:00:00',
      frequency: 1,
      initialSkipCount: 0,
      positive: true,
    };
  return { discriminator: 'OneTimeRecurrencePolicy', delay: '1.00:00:00' };
}

/** A delay in words, e.g. "2 days" or "12 hours, 30 minutes". */
export function recurrenceDelayLabel(value?: string) {
  if (!value) return 'no delay';
  const match = /^(?:(\d+)\.)?(\d+):(\d{2}):(\d{2})$/.exec(value);
  if (!match) return value;
  const amounts = [
    Number(match[1] ?? 0),
    Number(match[2]),
    Number(match[3]),
    Number(match[4]),
  ];
  const units = ['day', 'hour', 'minute', 'second'];
  return (
    amounts
      .flatMap((amount, index) =>
        amount ? [`${amount} ${units[index]}${amount === 1 ? '' : 's'}`] : []
      )
      .join(', ') || '0 seconds'
  );
}

/**
 * When one stage is due, e.g. "3 times, every 7 days" or "every 14 days until
 * the arrangement ends"; the delay is left out while it is incomplete.
 */
export function matrixStagePhrase(
  delay: string | undefined,
  maxOccurrences: number | null | string | undefined
) {
  const interval =
    delay === undefined ? undefined : recurrenceDelayLabel(delay);
  const every = !interval
    ? 'at an interval'
    : interval === '1 day'
      ? 'every day'
      : `every ${interval}`;
  if (maxOccurrences == null) return `${every} until the arrangement ends`;
  const times = Number(maxOccurrences);
  if (maxOccurrences === '' || !Number.isSafeInteger(times) || times < 0)
    return every;
  if (times === 0) return 'never (stage skipped)';
  if (times > 1) return `${times} times, ${every}`;
  return interval ? `once, after ${interval}` : 'once';
}

/**
 * When a child care schedule is due, e.g. "within 1 day of the start of stays
 * 1, 4, 7, 10 and so on"; undefined while the pattern is incomplete.
 * The time counts from the stay's start, whenever the stay ends.
 */
export function matrixChildCarePhrase(
  delay: string | undefined,
  frequency: unknown,
  initialSkipCount: unknown,
  positive: unknown
) {
  const stays = matrixChildCareStaysPreview(
    frequency,
    initialSkipCount,
    positive
  );
  if (!stays) return undefined;
  if (delay === undefined) return `at the start of ${stays}`;
  const interval = recurrenceDelayLabel(delay);
  return interval === '0 seconds'
    ? `on the first day of ${stays}`
    : `within ${interval} of the start of ${stays}`;
}

/**
 * The first child care stays a schedule applies to, counted from 1, e.g.
 * "stays 2, 5, 8, 11 and so on"; undefined while the pattern is incomplete.
 */
export function matrixChildCareStaysPreview(
  frequency: unknown,
  initialSkipCount: unknown,
  positive: unknown,
  shown = 4
): string | undefined {
  if (
    typeof frequency !== 'number' ||
    typeof initialSkipCount !== 'number' ||
    !Number.isSafeInteger(frequency) ||
    !Number.isSafeInteger(initialSkipCount) ||
    frequency < 1 ||
    initialSkipCount < 0 ||
    initialSkipCount >= frequency
  )
    return undefined;
  if (frequency === 1) return positive === false ? 'no stays' : 'every stay';
  const stays: number[] = [];
  for (let index = 0; stays.length < shown; index++)
    if ((index % frequency === initialSkipCount) === (positive !== false))
      stays.push(index + 1);
  return `stays ${stays.join(', ')} and so on`;
}

type MatrixStage = { delay: string; maxOccurrences?: number | null | string };

/**
 * Adds a stage at the end, so the stages already set keep their place. Only
 * the last stage may repeat until the arrangement ends, so when the current
 * last one does, the new stage takes that over and the old one runs once.
 */
export function addMatrixStage<S extends MatrixStage>(
  stages: readonly S[]
): MatrixStage[] {
  const last = stages.at(-1);
  if (!last || last.maxOccurrences != null)
    return [
      ...stages,
      { delay: last?.delay ?? '1.00:00:00', maxOccurrences: 1 },
    ];
  return [
    ...stages.slice(0, -1),
    { ...last, maxOccurrences: 1 },
    { delay: last.delay, maxOccurrences: null },
  ];
}
