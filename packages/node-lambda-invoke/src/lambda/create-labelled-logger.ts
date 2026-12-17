import type { Logger } from '../types';

/** the logger with the label in brackets in front of what it logs, so a line about a request (invoking, a failure) names the lambda like the lines about its process. Without a label it is the logger itself. */
const createLabelledLogger = (logger: Logger, label?: string): Logger => (label ? (...args) => logger(`[${label}]`, ...args) : logger);

export default createLabelledLogger;
