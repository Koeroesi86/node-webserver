import fs from 'fs';
import readCrontabLines from './read-crontab-lines';

describe('readCrontabLines', () => {
  afterEach(() => jest.restoreAllMocks());

  it('gives every line of the file, with either line ending', () => {
    jest.spyOn(fs, 'readFileSync').mockReturnValue('# a\r\n\n@daily true');

    expect(readCrontabLines('jobs.crontab')).toEqual(['# a', '', '@daily true']);
  });
});
