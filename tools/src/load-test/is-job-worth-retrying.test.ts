import { isJobWorthRetrying } from './is-job-worth-retrying';

const name = 'load-test / load-test (macos-latest)';
const step = (stepName: string, conclusion: string) => ({ name: stepName, conclusion });

describe('isJobWorthRetrying', () => {
  it.each([
    ['the job got no runner', { name, conclusion: 'cancelled', steps: [] }],
    ['the job failed without a step', { name, conclusion: 'failure' }],
    ['the job was cancelled', { name, conclusion: 'cancelled', steps: [step('Setup', 'success')] }],
    ['a step was cancelled', { name, conclusion: 'failure', steps: [step('Run load test', 'cancelled')] }],
  ])('retries a load test when %s', (_reason, job) => {
    expect(isJobWorthRetrying(job)).toBe(true);
  });

  it.each([
    ['a scenario failed', { name, conclusion: 'failure', steps: [step('Run load test', 'failure')] }],
    ['a step failed before the job was cancelled', { name, conclusion: 'cancelled', steps: [step('Setup', 'failure')] }],
    ['it failed with all steps passed', { name, conclusion: 'failure', steps: [step('Setup', 'success')] }],
    ['it is not a load test', { name: 'test / Lint and test (macos-latest)', conclusion: 'cancelled', steps: [] }],
  ])('leaves a job when %s', (_reason, job) => {
    expect(isJobWorthRetrying(job)).toBe(false);
  });
});
