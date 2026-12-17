/** a row of the comparison table of an attempt: the metric, what the base and the pull request measured, and the verdict (✅ passed, ❌ failed, ➖ not judged) */
export interface SummaryRow {
  metric: string;
  base: string;
  head: string;
  verdict: string;
}

/** how often a metric failed over the attempts, and how often it was the only one that did */
export interface FailedMetricCount {
  metric: string;
  failed: number;
  alone: number;
  /** what the base and the pull request measured in the attempts that failed, as `base → pull request` */
  values: string[];
}

export interface AttemptCounts {
  attempts: number;
  failedAttempts: number;
  metrics: FailedMetricCount[];
}
