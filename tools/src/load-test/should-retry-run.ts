import { requiredChecksJob } from '../constants/load-test';
import type { WorkflowJob } from '../types/load-test-retry';
import { isJobWorthRetrying } from './is-job-worth-retrying';

const passed = new Set(['success', 'skipped', 'neutral']);

/** whether all that kept a run from passing are load tests worth another runner, as GitHub runs all failed jobs of a run again, not some of them */
export const shouldRetryRun = (jobs: WorkflowJob[]): boolean => {
  const failed = jobs.filter(({ name, conclusion }) => name !== requiredChecksJob && !passed.has(conclusion ?? ''));

  return failed.length > 0 && failed.every(isJobWorthRetrying);
};
