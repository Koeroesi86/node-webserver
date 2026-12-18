import { chooseK6Runner } from './choose-k6-runner';
import { isCommandAvailable } from './is-command-available';

jest.mock('./is-command-available');

describe('chooseK6Runner', () => {
  const installed = (...commands: string[]) => jest.mocked(isCommandAvailable).mockImplementation((command) => commands.includes(command));

  it('takes the installed k6, also when Docker is there', () => {
    installed('k6', 'docker');

    expect(chooseK6Runner()).toBe('native');
    expect(isCommandAvailable).toHaveBeenCalledWith('k6', ['version']);
  });

  it('falls back to Docker', () => {
    installed('docker');

    expect(chooseK6Runner()).toBe('docker');
    expect(isCommandAvailable).toHaveBeenCalledWith('docker', ['--version']);
  });

  it('is undefined with neither', () => {
    installed();

    expect(chooseK6Runner()).toBeUndefined();
  });
});
