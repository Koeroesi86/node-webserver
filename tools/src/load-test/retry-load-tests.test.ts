import type { GithubRequest } from '../types/merge-queue';
import type { WorkflowJob, WorkflowRun } from '../types/load-test-retry';
import { retryLoadTests } from './retry-load-tests';

const run: WorkflowRun = {
  id: 7,
  run_number: 3,
  run_attempt: 1,
  workflow_id: 5,
  status: 'completed',
  conclusion: 'failure',
  head_branch: 'fix/a b',
  head_repository: { full_name: 'owner/name' },
};
const cancelled: WorkflowJob = { name: 'load-test / load-test (windows-latest)', conclusion: 'cancelled', steps: [] };

describe('retryLoadTests', () => {
  const retry = async (changes: Partial<WorkflowRun> = {}, jobs = [cancelled], others: WorkflowRun[] = [run]) => {
    const request = jest.fn(async (path: string) => {
      if (path.includes('/jobs')) return { jobs };
      if (path.includes('/workflows/')) return { workflow_runs: others };

      return { ...run, ...changes };
    });
    const message = await retryLoadTests({ request: request as GithubRequest, repository: 'owner/name' }, '7');

    return { message, calls: request.mock.calls };
  };

  it('runs the failed jobs again, after a look at the jobs of the attempt and the runs of the branch', async () => {
    const { message, calls } = await retry({ run_attempt: 2 });

    expect(message).toBe('Running the failed jobs of run 7 again, attempt 3 of 3');
    expect(calls).toEqual([
      ['/repos/owner/name/actions/runs/7'],
      ['/repos/owner/name/actions/runs/7/attempts/2/jobs?per_page=100'],
      ['/repos/owner/name/actions/workflows/5/runs?branch=fix%2Fa%20b&per_page=100'],
      ['/repos/owner/name/actions/runs/7/rerun-failed-jobs', { method: 'POST' }],
    ]);
  });

  it('does not mind a newer run of a fork for a branch of the same name', async () => {
    const { message } = await retry({}, [cancelled], [{ ...run, run_number: 4, head_repository: { full_name: 'fork/name' } }]);

    expect(message).toContain('again');
  });

  it.each([
    ['was cancelled by hand or by a newer one', { conclusion: 'cancelled' }, 'has not failed'],
    ['runs again already', { status: 'in_progress', conclusion: null }, 'has not failed'],
    ['was attempted often enough', { run_attempt: 3 }, 'stays failed'],
  ])('leaves a run that %s', async (_reason, changes, expected) => {
    const { message, calls } = await retry(changes);

    expect(message).toContain(expected);
    expect(calls).toHaveLength(1);
  });

  it('leaves a run with a failure of its own', async () => {
    const { message, calls } = await retry({}, [cancelled, { name: 'audit', conclusion: 'failure' }]);

    expect(message).toContain('not of a runner');
    expect(calls).toHaveLength(2);
  });

  it('leaves a run that a newer one of the branch replaced', async () => {
    const { message, calls } = await retry({}, [cancelled], [{ ...run, run_number: 4 }, run]);

    expect(message).toContain('has a newer one');
    expect(calls).toHaveLength(3);
  });
});
