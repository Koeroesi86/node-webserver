export const defaultPortHttp = '8080';
export const defaultPortHttps = '8443';
export const defaultRounds = 3;
export const defaultDuration = '15s';
export const defaultCpuDuration = '10s';
export const defaultBinaryDuration = '10s';

/** the server is polled this many times, this many milliseconds apart, until it answers */
export const serverReadyAttempts = 60;
export const serverReadyIntervalMs = 500;
/** a server that does not leave this soon after it was asked to is killed */
export const serverStopTimeoutMs = 5000;

/** the share of the time of a load test that was steal from which the numbers say little */
export const stealWarningPercent = 5;

/** the metric of the latency of a route, k6 tags the requests with `route` */
export const routeDurationPattern = /^http_req_duration\{route:(.+)\}$/;

/** the official image of k6 (https://hub.docker.com/r/grafana/k6), the version the workflow installs */
export const k6Image = 'grafana/k6:1.2.2';

/** the jobs of pr-checks.yml that run load-test.yml */
export const loadTestJobPattern = /^load-test \/ load-test \(.+\)$/;
/** the job that fails whenever another one does */
export const requiredChecksJob = 'required-checks';
/** the first run of a workflow and two retries */
export const maxRunAttempts = 3;
