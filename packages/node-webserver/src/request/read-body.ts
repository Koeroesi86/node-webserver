import type { Request } from 'express';

/**
 * The body of a request as text, rejected when it is larger than the limit. The rest of such a body is read and thrown away before it rejects: an answer that
 * closes the connection with some of it unread resets the connection, and the client loses the answer.
 */
const readBody = (request: Request, limit: number) =>
  new Promise<string>((resolve, reject) => {
    const parts: Buffer[] = [];
    let size = 0;

    request.on('data', (part: Buffer) => {
      size += part.length;
      if (size <= limit) parts.push(part);
    });
    request.on('end', () => {
      if (size > limit) reject(new Error(`The body is larger than ${limit} bytes.`));
      else resolve(Buffer.concat(parts).toString('utf8'));
    });
    request.on('error', reject);
  });

export default readBody;
