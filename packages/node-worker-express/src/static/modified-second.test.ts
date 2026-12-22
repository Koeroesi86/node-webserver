import fs from 'fs';
import os from 'os';
import path from 'path';
import modifiedSecond from './modified-second';

describe('modifiedSecond', () => {
  it('cuts the milliseconds', () => {
    expect(modifiedSecond(Date.UTC(2026, 0, 2, 3, 4, 5, 678))).toBe(Date.UTC(2026, 0, 2, 3, 4, 5));
  });

  it('is the second of the Last-Modified header, also in the last half millisecond of a second', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'modified-second-'));
    const fileName = path.join(directory, 'file.txt');

    try {
      fs.writeFileSync(fileName, 'a');
      fs.utimesSync(fileName, 1000.9996, 1000.9996);

      const { mtime, mtimeMs } = fs.statSync(fileName);

      expect(modifiedSecond(mtimeMs)).toBe(Date.parse(mtime.toUTCString()));
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});
