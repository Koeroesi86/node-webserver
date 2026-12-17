# Node Lambda invoke

A library that can be easily used for AWS lambda functions locally

## Dependencies

* [Node](https://nodejs.org/en/)
* [pnpm](https://pnpm.io/) (for development in this workspace)

## Usage

```bash
pnpm add @koeroesi86/node-lambda-invoke
```

Or with npm
```bash
npm i --save @koeroesi86/node-lambda-invoke
```

## Example

```javascript
const http = require('http');
const { httpMiddleware } = require('@koeroesi86/node-lambda-invoke');

const host = 'localhost';
const port = 8080;

const lambdaPath = './pathOfLambda.js';
const handlerKey = 'handler';
const logger = console.log;
const limit = 100; // limit of running lambdas of this middleware, defaults to the number of CPU cores, 0 for no limit

http
  .createServer(httpMiddleware({
    lambdaPath,
    handlerKey,
    logger,
    limit,
  }))
  .listen(
    { host, port, exclusive: true },
    () => console.log(`Server running on http://${host}:${port}`)
  );
```

`flushOutput()` on the middleware logs the lines that its lambdas wrote without a line break after it, for a process that ends before their output does (they are logged when the output ends otherwise).

`close()` on the middleware stops its lambdas, the idle ones at once and the busy ones once they answered, for a middleware that is not used any more. A request that still comes gets a lambda that stops after it.
`handle(request, response, pathParameters)` on the middleware does the same as calling it, and gives the lambda the `pathParameters` of the event, for a server that chooses between several middlewares by the path and has more to tell about it than the lambda (the named groups of a route).
Every middleware has the pool, and so the limit, of its own lambda and handler, which is how `@koeroesi86/node-webserver` gives each route of a lambda server its own limit.
The lambdas are workers of the pool of [`@koeroesi86/node-worker/pool`](../node-worker#the-pool-of-worker-processes): a lambda process answers one request at a time, the body of a request is streamed to it while it arrives, and the request and the response travel over the framed channel of the pool, as bytes.

## Running locally

```bash
pnpm start
```

## Configuration

The options of `httpMiddleware`:

| | |
| --- | --- |
| `lambdaPath` | the file of the handler |
| `handlerKey` | the export of the handler, `handler` by default |
| `logger` | gets the output of the lambdas, line by line with the time in front, and what happens to them. A line is logged once it ends (`\n`, `\r\n` or `\r`) or the output does, blank lines are left out and one of more than 16384 characters comes in pieces of that length. |
| `label` | names the lambdas in those lines, in brackets after the time (`[2026-01-31 12:00:00.00] [api] listening`), and in the lines about their requests (`Invoking lambda`, a failure) in brackets in front (`[api] Invoking lambda ...`), none by default |
| `logOutput` | whether what the lambdas write goes to the `logger`, true by default. With false it is read and dropped, what happens to the lambdas is still logged. |
| `limit` | how many lambdas the middleware may run, the number of CPU cores by default, 0 for no limit. Every middleware has a limit of its own. |
| `acquireTimeout` | how long a request waits for a lambda when all of them are busy and the limit is reached, 10000 ms by default, then it is answered with 503 |
| `startTimeout` | how long a lambda may take to load its module and start, 10000 ms by default, then it is stopped and the request is answered with 502 |
| `timeout` | how long the handler may take to answer, 900000 ms (15 minutes) by default, then the lambda is stopped and the request is answered with 504 |
| `limitRequestBody` | the largest body of a request in bytes, 6291456 (6 MiB, the payload limit of AWS) by default, 0 for no limit. Larger ones are answered with 413. |
| `restrictFileSystem` | whether a lambda can only write to its own folder (`os.tmpdir()`) and not to the rest of the file system, true by default. Needs a node with the permission model. |
| `env` | variables for the lambdas, which get only a few of the process that runs the middleware (`PATH`, `HOME`, `TZ`, ...) and the ones AWS sets for a function (`AWS_LAMBDA_FUNCTION_NAME`, `LAMBDA_TASK_ROOT`, `_HANDLER`) |

A lambda answers one request at a time. It is an AWS Lambda handler behind API Gateway (a REST API with the proxy integration), as far as that goes on one machine, and the README of [`@koeroesi86/node-webserver`](../node-webserver) describes the event, the context,
the answers, the storage and the differences in full. In short:

* the handler gets the event of the proxy integration, with `body` and `isBase64Encoded`, and a context with `awsRequestId` and `getRemainingTimeInMillis()`; it can be `async` or use the callback, be nested (`controllers.users.get`) and be in an ES module;
* requests that find all lambdas busy wait in line, first come first served, without polling, and leave it when their client goes away. `getLambdaStats()` reports `waiting` (the line) and `abandoned` (requests that left it) for the middlewares that were not given a `stats` registry; `createLambdaStats()` makes one for a server of its own (`stats` option of `httpMiddleware`, read with its `getStats()`), so that a second server in the process does not count in it;
* failures are answered the way API Gateway answers them, with a JSON `message`: 502 `Internal server error` for a failed handler, a malformed response or a lambda that does not start or exits, 504 `Endpoint request timed out`, 503 `Service Unavailable` and 413 `Request Entity Too Large`;
* a lambda has a `/tmp` of its own (`os.tmpdir()`) and cannot write anywhere else, it is drained after 14 minutes and 30 seconds and stopped when it is idle.
