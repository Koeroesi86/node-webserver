import { EventEmitter, once } from 'events';
import { gunzipSync } from 'zlib';
import type { Response } from 'express';
import startCompressing from './start-compressing';
import { compressionStreams } from './compression-streams';

describe('startCompressing', () => {
  const setup = (write: (chunk: Buffer) => boolean = () => true) => {
    const order: string[] = [];
    const chunks: Buffer[] = [];
    const response = Object.assign(new EventEmitter(), { destroy: jest.fn() });
    const release = jest.fn(() => order.push('release'));
    const output = {
      write: jest.fn((...args: unknown[]) => {
        const [chunk] = args;
        if (Buffer.isBuffer(chunk)) chunks.push(chunk);
        return Buffer.isBuffer(chunk) ? write(chunk) : true;
      }),
      end: jest.fn(() => order.push('end')),
    };
    const compressor = startCompressing(response as unknown as Response, output, 'gzip', {}, undefined, { getActive: () => 0, acquire: () => release });

    return { compressor, response, output, release, chunks, order };
  };

  it('sends the compressed body through the output, gives the place back and then ends the output', async () => {
    const { compressor, output, chunks, order } = setup();

    compressor.end('hello world');
    await once(compressor, 'close');

    expect(gunzipSync(Buffer.concat(chunks)).toString()).toBe('hello world');
    expect(output.end).toHaveBeenCalledTimes(1);
    // the next request of the client finds the place free
    expect(order).toEqual(['release', 'end', 'release']);
  });

  it('pauses the source while the client does not keep up, and goes on once the response drained', async () => {
    const { compressor, response } = setup(() => false);

    compressor.write('some data');
    await once(compressor, 'data');
    expect(compressor.isPaused()).toBe(true);

    response.emit('drain');

    expect(compressor.isPaused()).toBe(false);
  });

  it('destroys the response when the compression fails, as the status is on its way already', async () => {
    const { compressor, response } = setup();

    compressor.emit('error', new Error('the stream broke'));

    expect(response.destroy).toHaveBeenCalledTimes(1);
  });

  it('stops compressing and gives the place back when the client goes away', async () => {
    const { compressor, response, release } = setup();
    const closed = once(compressor, 'close');

    response.emit('close');
    await closed;

    expect(compressor.destroyed).toBe(true);
    expect(release).toHaveBeenCalled();
  });

  it('hands the length of the body to the stream of the encoding, which brotli uses as a hint', () => {
    const create = jest.spyOn(compressionStreams, 'br');
    const response = Object.assign(new EventEmitter(), { destroy: jest.fn() });
    const output = { write: jest.fn(() => true), end: jest.fn() };

    startCompressing(response as unknown as Response, output, 'br', { brotliQuality: 5 }, 1234, { getActive: () => 0, acquire: () => jest.fn() }).destroy();

    expect(create).toHaveBeenCalledWith({ brotliQuality: 5 }, 1234);
    create.mockRestore();
  });
});
