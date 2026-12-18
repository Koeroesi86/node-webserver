import type { SummaryRow } from '../types/attempt-counts';

const verdicts = ['✅', '❌', '➖'];

/** the judged and informational rows of the table of a comparison summary, the header, the separator and the lists around the table are left out */
export const parseSummaryRows = (markdown: string): SummaryRow[] =>
  markdown
    .split('\n')
    .filter((line) => line.startsWith('| ') && line.endsWith(' |'))
    .map((line) => line.slice(2, -2).split(' | '))
    .filter((cells) => cells.length === 5 && verdicts.includes(cells[4]))
    .map(([metric, base, head, , verdict]) => ({ metric, base, head, verdict }));
