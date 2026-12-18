import { loadTestJobPattern } from '../constants/load-test';
import type { WorkflowJob } from '../types/load-test-retry';

/**
 * Whether a job that did not pass is a load test that the runner is to blame for: it was cancelled or never got a runner.
 * A step that failed is a failure of the change.
 */
export const isJobWorthRetrying = ({ name, conclusion, steps = [] }: WorkflowJob): boolean => {
  if (!loadTestJobPattern.test(name) || steps.some((step) => step.conclusion === 'failure')) {
    return false;
  }

  return conclusion === 'cancelled' || steps.length === 0 || steps.some((step) => step.conclusion === 'cancelled');
};
