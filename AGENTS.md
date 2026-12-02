# Agent instructions

Entry point for any coding agent, local models included. It is short on purpose: read the linked file for a topic only when the task touches it.

`CLAUDE.md` is the source of truth for commands, layout, code style and pull requests. Read it first; do not copy its rules anywhere else.

## Before and after a local model session

```sh
.claude/configs/gpu-power.sh on    # before the first model call: applies GPU_POWER_LIMIT from .env (empty = no throttling)
.claude/configs/gpu-power.sh off   # after the last one, also when the task failed: restores the saved limit
```

## Read on demand

| Task touches | Read |
|---|---|
| anything (commands, layout, style, PR rules) | `CLAUDE.md` |
| `packages/**`, versions, publishing | `.claude/rules/versions-and-publishing.md` |
| `.github/**` | `.claude/rules/workflows.md` |
| request path, workers, proxying | the design section of `README.md`, then `docs/architecture.md` |
| a failing hook or CI job | `docs/guides/agent-troubleshooting.md`, or the `check-ci` skill |
| LM Studio, models per skill, power limit | `docs/guides/local-agents.md` |
| a workflow with a skill (`check-ci`, `open-pr`, `verify-change`, `verify-task`, `task-gaps`, `close-merged-branches`) | `.claude/skills/<name>/SKILL.md` |

## Hard rules (the hooks enforce them)

- Never push to `master`, never `--no-verify`, never `prettier --write` (use `pnpm exec eslint --fix <paths>`).
- Do not comment on pull requests; the description is the place.
- Before saying a change is done: `pnpm lint`, `pnpm build`, `pnpm quality`, `pnpm test:integration`, and say which you did not run.
