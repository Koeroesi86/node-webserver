export interface WorkflowStep {
  name: string;
  conclusion: string | null;
}

export interface WorkflowJob {
  name: string;
  conclusion: string | null;
  steps?: WorkflowStep[];
}

export interface WorkflowRun {
  id: number;
  run_number: number;
  run_attempt: number;
  workflow_id: number;
  status: string;
  conclusion: string | null;
  head_branch: string;
  /** null once the fork is deleted */
  head_repository: { full_name: string } | null;
}
