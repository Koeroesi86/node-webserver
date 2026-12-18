import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import getCharset from './get-charset';

describe('getCharset', () => {
  let folder: string;

  beforeAll(async () => {
    folder = await fs.mkdtemp(path.join(os.tmpdir(), 'charset-'));
  });

  afterAll(() => fs.rm(folder, { recursive: true, force: true }));

  it.each([
    ['utf-8', [0xef, 0xbb, 0xbf, 0x61]],
    ['utf-16be', [0xfe, 0xff, 0x00, 0x61]],
    ['utf-16le', [0xff, 0xfe, 0x61, 0x00]],
  ])('names the charset of a %s byte order mark with a label that is known', async (charset, bytes) => {
    expect(await getCharset(Buffer.from(bytes), 'unused')).toBe(charset);
    expect(new TextDecoder(charset).encoding).toBe(charset);
  });

  it('does not take a byte order mark that was encoded twice for latin-1', async () => {
    const body = Buffer.from('ï»¿text');
    const fileName = path.join(folder, 'encoded-twice.txt');
    await fs.writeFile(fileName, body);

    expect(await getCharset(body, fileName)).not.toBe('iso-8859-1');
  });

  it('does not run anything from a file name', async () => {
    // a shell would run the part after the semicolon in the working directory
    const fileName = path.join(folder, 'file; touch marker');
    await fs.writeFile(fileName, 'text');
    const workingDirectory = process.cwd();
    process.chdir(folder);

    try {
      await getCharset(Buffer.from('text'), fileName);
    } finally {
      process.chdir(workingDirectory);
    }

    await expect(fs.access(path.join(folder, 'marker'))).rejects.toThrow();
  });
});
