import { countFailedMetrics, formatAttemptCounts, readAttemptSummaries } from '../compare';

// Counts which rows of the comparison with the base failed over the attempts of many runs of the load test, to decide a limit by evidence (#268).
//   gh run download <run> -p 'load-test-results-*' -D results/<run>   (for each run)
//   node count-failed-attempts.js results
// Reads every compare-summary-attempt-<n>.md below the folder, at any depth, and prints how often each row failed, how often it was the only one, and what both sides measured then.
const [folder] = process.argv.slice(2);

if (folder === undefined) {
  console.error('Usage: node count-failed-attempts.js <folder with the downloaded results>');
  process.exit(1);
}

console.log(formatAttemptCounts(countFailedMetrics(readAttemptSummaries(folder))));
