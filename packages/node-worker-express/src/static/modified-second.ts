/**
 * The modification time as `Last-Modified` shows it, in milliseconds at the start of the second: node builds the date of the stats from the rounded milliseconds,
 * so a time in the last half millisecond of a second is shown as the next one, and the validators of the client must be compared with that.
 */
const modifiedSecond = (mtimeMs: number) => Math.floor(Math.round(mtimeMs) / 1000) * 1000;

export default modifiedSecond;
