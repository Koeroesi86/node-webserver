import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

// Byte order mark
const isUtf8 = (body: Buffer) => body[0] === 0xef && body[1] === 0xbb && body[2] === 0xbf;
const isUtf16be = (body: Buffer) => body[0] === 0xfe && body[1] === 0xff;
const isUtf16le = (body: Buffer) => body[0] === 0xff && body[1] === 0xfe;

// TODO: implement
async function getCharset(body: Buffer, fileName: string): Promise<string> {
  if (isUtf8(body)) return 'utf-8';
  if (isUtf16be(body)) return 'utf-16be';
  if (isUtf16le(body)) return 'utf-16le';

  // no shell is involved and the event loop is not blocked while the file command runs
  return execFileAsync('file', ['-b', '--mime-encoding', fileName], { encoding: 'utf8' })
    .then(({ stdout }) => stdout.trim())
    .catch(() => '');
}

export default getCharset;
