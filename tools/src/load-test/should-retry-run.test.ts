import { shouldRetryRun } from './should-retry-run';

const cancelled = { name: 'load-test / load-test (macos-latest)', conclusion: 'cancelled', steps: [] };
const passed = { name: 'build', conclusion: 'success' };
const required = { name: 'required-checks', conclusion: 'failure' };

describe('shouldRetryRun', () => {
  it('retries when only load tests that are worth it did not pass', () => {
    expect(shouldRetryRun([passed, { name: 'docs', conclusion: 'skipped' }, cancelled, required])).toBe(true);
  });

  it('does not retry when anything else failed too', () => {
    expect(shouldRetryRun([cancelled, { name: 'audit', conclusion: 'failure' }, required])).toBe(false);
  });

  it('does not retry when there is no load test to run again', () => {
    expect(shouldRetryRun([passed, required])).toBe(false);
  });
});
