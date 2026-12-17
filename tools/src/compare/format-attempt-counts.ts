import type { AttemptCounts } from '../types/attempt-counts';

/** the counts as markdown, for the terminal or an issue */
export const formatAttemptCounts = ({ attempts, failedAttempts, metrics }: AttemptCounts) =>
  [
    `${failedAttempts} of ${attempts} attempts failed`,
    '',
    ...(metrics.length === 0
      ? []
      : [
          '| Metric | Failed | Failed alone | Base → pull request in the failed attempts |',
          '| --- | --- | --- | --- |',
          ...metrics.map(({ metric, failed, alone, values }) => `| ${metric} | ${failed} | ${alone} | ${values.join(', ')} |`),
        ]),
  ].join('\n');
