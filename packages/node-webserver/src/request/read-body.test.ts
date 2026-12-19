import { EventEmitter } from 'events';
import type { Request } from 'express';
import readBody from './read-body';

const createRequest = () => Object.assign(new EventEmitter(), { destroy: jest.fn() });

describe('readBody', () => {
  it('joins the parts of the body into text', async () => {
    const request = createRequest();
    const body = readBody(request as unknown as Request, 100);

    request.emit('data', Buffer.from('hel'));
    request.emit('data', Buffer.from('lo'));
    request.emit('end');

    await expect(body).resolves.toBe('hello');
  });

  it('rejects a body beyond the limit only once all of it has arrived, without closing the request', async () => {
    const request = createRequest();
    const rejected = jest.fn();
    const body = readBody(request as unknown as Request, 4).catch(rejected);

    request.emit('data', Buffer.from('abc'));
    request.emit('data', Buffer.from('de'));
    await new Promise(setImmediate);

    expect(rejected).not.toHaveBeenCalled();
    expect(request.destroy).not.toHaveBeenCalled();

    request.emit('end');
    await body;

    expect(rejected).toHaveBeenCalledWith(new Error('The body is larger than 4 bytes.'));
  });

  it('accepts a body of exactly the limit', async () => {
    const request = createRequest();
    const body = readBody(request as unknown as Request, 3);

    request.emit('data', Buffer.from('abc'));
    request.emit('end');

    await expect(body).resolves.toBe('abc');
  });

  it('rejects with the error of the request', async () => {
    const request = createRequest();
    const body = readBody(request as unknown as Request, 100);

    request.emit('error', new Error('aborted'));

    await expect(body).rejects.toThrow('aborted');
  });
});
