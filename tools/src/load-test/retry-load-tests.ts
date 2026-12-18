import { maxRunAttempts } from '../constants/load-test';
import type { WorkflowJob, WorkflowRun } from '../types/load-test-retry';
import type { PullRequestTarget } from '../types/merge-queue';
import { shouldRetryRun } from './should-retry-run';

/** runs the failed load tests of a run again when the runner is to blame for them, and says what it did */
export const retryLoadTests = async ({ request, repository }: Pick<PullRequestTarget, 'request' | 'repository'>, runId: string): Promise<string> => {
  const path = `/repos/${repository}/actions`;
  const run = await request<WorkflowRun>(`${path}/runs/${runId}`);

  if (run.status !== 'completed' || run.conclusion !== 'failure') {
    return `Run ${runId} has not failed, nothing to do`;
  }

  if (run.run_attempt >= maxRunAttempts) {
    return `Run ${runId} was attempted ${run.run_attempt} times, it stays failed`;
  }

  const { jobs } = await request<{ jobs: WorkflowJob[] }>(`${path}/runs/${runId}/attempts/${run.run_attempt}/jobs?per_page=100`);

  if (!shouldRetryRun(jobs)) {
    return `Run ${runId} has failures that are not of a runner, nothing to do`;
  }

  const { workflow_runs: runs } = await request<{ workflow_runs: WorkflowRun[] }>(
    `${path}/workflows/${run.workflow_id}/runs?branch=${encodeURIComponent(run.head_branch)}&per_page=100`
  );

  // running an older one again would cancel the newer one, as they share a concurrency group
  if (runs.some((other) => other.run_number > run.run_number && other.head_repository?.full_name === run.head_repository?.full_name)) {
    return `Run ${runId} has a newer one for its branch, nothing to do`;
  }

  await request(`${path}/runs/${runId}/rerun-failed-jobs`, { method: 'POST' });

  return `Running the failed jobs of run ${runId} again, attempt ${run.run_attempt + 1} of ${maxRunAttempts}`;
};
