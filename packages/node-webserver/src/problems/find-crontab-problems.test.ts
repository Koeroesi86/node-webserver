import fs from 'fs';
import os from 'os';
import path from 'path';
import findCrontabProblems from './find-crontab-problems';

describe('findCrontabProblems', () => {
  let folder: string;

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'crontab-problems-'));
  });

  afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

  const write = (content: string) => {
    const file = path.join(folder, 'jobs.crontab');
    fs.writeFileSync(file, content);
    return file;
  };
  const messages = (crontab: string | undefined, platform: NodeJS.Platform = 'linux') =>
    findCrontabProblems({ crontab }, 'a', platform).map(({ message }) => message);

  it('has nothing against a server without a crontab, or with a file of jobs', () => {
    expect(messages(undefined)).toEqual([]);
    expect(messages(write('# nightly\n@daily true\n'))).toEqual([]);
  });

  it('names the line that is not installed', () => {
    const file = write('@daily true\nPATH=/bin\n');

    expect(messages(file)).toEqual([expect.stringContaining(`line 2 of ${file} sets a variable`)]);
  });

  it('refuses a file that is not there', () => {
    expect(messages(path.join(folder, 'none'))).toEqual([expect.stringContaining('is not a file')]);
  });

  it('takes what the Task Scheduler can do on Windows, and names the line it cannot', () => {
    expect(messages(write('@daily true\n0 4 * * 1-5 true'), 'win32')).toEqual([expect.stringMatching(/line 2 .* Task Scheduler/)]);
    expect(messages(write('0 4 * * 1-5 true'), 'linux')).toEqual([]);
  });
});
