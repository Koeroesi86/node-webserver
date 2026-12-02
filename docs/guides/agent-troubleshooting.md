# Agent troubleshooting

What to check when a hook or a CI job stops an agent. The hooks and their rules are described in [`CLAUDE.md`](https://github.com/Koeroesi86/node-webserver/blob/master/CLAUDE.md); this page only maps a symptom to a fix.

| Symptom | Likely cause | Fix |
|---|---|---|
| `standards-gate` blocks a command | `prettier --write`, a push to `master`, `--no-verify`, `gh pr comment`, or the text of a commit message quoting one of them | use `pnpm exec eslint --fix <paths>`, work on a branch, reword the message |
| `standards-gate` blocks a commit or push | an added file is not kebab-case, is missing from the `index.ts` of its folder, or a function file exports more than one thing or has no test | fix the file, run `node tools/dist/scripts/check-layout.js` after `pnpm build` |
| `fallow-gate` blocks a commit | a function over the complexity limits, an unused file or export, an import across a boundary of `.fallowrc.jsonc`, duplication, a cycle through barrels | `pnpm fallow` shows the finding; a new `workspace:*` dependency goes into the `boundaries` rules |
| a hook did nothing | `jq` or `node` is not on the `PATH` of the shell, the hooks then skip silently | prefix the `PATH` as in `CLAUDE.md` (local pitfalls) |
| CI fails on the load test only | a real regression, or runner noise (the Windows and macOS comparisons are noisy) | read the log with `gh run view <run> --job <job> --log-failed \| tail -150` or the `check-ci` skill; stabilise noisy runs, do not demote them |
| a test passes only on a retry | `jest-retry.js` retries twice, so it is flaky | wait for the event instead of sleeping, use fake timers and mocks |
