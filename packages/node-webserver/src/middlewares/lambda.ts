import { basename, extname } from 'path';
import type { IncomingMessage, ServerResponse } from 'http';
import { httpMiddleware } from '@koeroesi86/node-lambda-invoke';
import type { HttpMiddleware, LambdaStats } from '@koeroesi86/node-lambda-invoke';
import type { LambdaOptions, Logger, ServerConfig } from '../types';
import createLambdaRouteTable from './lambda-route-table';

type LambdaHandler = ((request: IncomingMessage, response: ServerResponse, next?: () => void) => void) & { close: () => void; flushOutput: () => void };

/** the same message and shape as the failures of the lambdas, which API Gateway answers with a JSON object */
const notFound = (response: ServerResponse) => {
  response.writeHead(404, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify({ message: 'Not Found' }));
};

const pathnameOf = ({ url = '/' }: IncomingMessage) => {
  const queryStart = url.indexOf('?');
  return (queryStart === -1 ? url : url.slice(0, queryStart)) || '/';
};

interface CreateLambdaParams {
  logger: Logger;
  /** the host of the server, which its lambdas are named with in the logs */
  hostname: string;
  config: LambdaOptions | undefined;
  lambda: string;
  handler: string | undefined;
  limit: number | undefined;
  stats?: LambdaStats;
  /** a server with routes runs several lambdas under one host, so their lines say which one wrote them: this follows the host in the label */
  name?: string;
}

/** the file without its extension and the handler, as `orders.list`: short, and what the lambda is rather than where it is mounted */
const nameOf = (lambda: string, handler: string) => `${basename(lambda.replace(/\\/g, '/'), extname(lambda))}.${handler}`;

const createLambda = ({ logger, hostname, config, lambda, handler, limit, stats, name }: CreateLambdaParams) =>
  httpMiddleware({
    lambdaPath: lambda.replace(/\\/g, '/'),
    handlerKey: handler || 'handler',
    logger: logger.info,
    label: name ? `${hostname} ${name}` : hostname,
    // no lines are built for a level that is off
    logOutput: logger.isEnabled('info'),
    limit,
    acquireTimeout: config?.acquireTimeout,
    startTimeout: config?.startTimeout,
    timeout: config?.timeout,
    limitRequestBody: config?.limitRequestBody,
    restrictFileSystem: config?.restrictFileSystem,
    env: config?.env,
    stats,
  });

/** what all the lambdas of a server share */
type ServerLambdas = Pick<CreateLambdaParams, 'logger' | 'hostname' | 'config' | 'stats'>;

const createFallbackLambda = (shared: ServerLambdas, nameOfLambda: (lambda: string, handler: string | undefined, where: string) => string) =>
  shared.config?.lambda
    ? createLambda({
        ...shared,
        lambda: shared.config.lambda,
        handler: shared.config.handler,
        limit: shared.config.limit,
        name: nameOfLambda(shared.config.lambda, shared.config.handler, 'fallback'),
      })
    : undefined;

const dispatchRequest =
  (match: ReturnType<typeof createLambdaRouteTable>, fallback: HttpMiddleware | undefined): ((request: IncomingMessage, response: ServerResponse) => void) =>
  (request, response) => {
    const found = match(pathnameOf(request));
    if (found) return found.target.handle(request, response, found.pathParameters);
    if (fallback) return fallback.handle(request, response);
    notFound(response);
  };

const closeLambdas = (started: HttpMiddleware[]) => started.forEach((route) => route.close());

const flushLambdas = (started: HttpMiddleware[]) => started.forEach((route) => route.flushOutput());

/** `stats` is where the pools of the lambdas list themselves, for the stats of the server that runs them */
const lambdaMiddleware = (instance: ServerConfig, logger: Logger, stats?: LambdaStats): LambdaHandler => {
  const { hostname, lambdaOptions: config } = instance;
  const routes = config?.routes ?? [];
  const shared = { logger, hostname, config, stats };

  if (routes.length === 0) {
    return createLambda({ ...shared, lambda: config?.lambda || '', handler: config?.handler, limit: config?.limit });
  }

  // two lambdas of one host with the same file name and handler (the same function on two routes, or `a/orders.js` and `b/orders.js`) are told apart by where they are mounted
  const names = [...routes, ...(config?.lambda ? [{ lambda: config.lambda, handler: config.handler }] : [])].map(({ lambda, handler }) =>
    nameOf(lambda, handler || 'handler')
  );
  const nameOfLambda = (lambda: string, handler: string | undefined, where: string) => {
    const name = nameOf(lambda, handler || 'handler');
    return names.filter((other) => other === name).length > 1 ? `${name} ${where}` : name;
  };

  // the routes are matched before a lambda is taken, and each one has the pool and so the limit of its own lambda and handler
  const started: HttpMiddleware[] = [];
  try {
    const match = createLambdaRouteTable(
      routes,
      (route) =>
        createLambda({
          ...shared,
          lambda: route.lambda,
          handler: route.handler,
          limit: route.limit ?? config?.limit,
          name: nameOfLambda(route.lambda, route.handler, 'path' in route ? route.path : route.pattern),
        }),
      started
    );
    const fallback = createFallbackLambda(shared, nameOfLambda);
    started.push(...(fallback ? [fallback] : []));

    return Object.assign(dispatchRequest(match, fallback), { close: () => closeLambdas(started), flushOutput: () => flushLambdas(started) });
  } catch (error) {
    closeLambdas(started);
    throw error;
  }
};

export default lambdaMiddleware;
