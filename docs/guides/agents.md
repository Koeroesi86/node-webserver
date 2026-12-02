# Agents guide

How coding agents work in this repository. The conventions themselves live in [`CLAUDE.md`](https://github.com/Koeroesi86/node-webserver/blob/master/CLAUDE.md), the single source of truth; the pages here only add what it does not cover.

[`AGENTS.md`](https://github.com/Koeroesi86/node-webserver/blob/master/AGENTS.md) in the root is the short entry point for an agent: it lists which file to read for which task, so an agent loads only what it needs.

| Page | Read it for |
|---|---|
| [Local agents](./local-agents) | LM Studio and the Bionic MCP server, the model of each skill, the GPU power limit |
| [Agent troubleshooting](./agent-troubleshooting) | a hook or a CI job that stops an agent |

## What is where

| Path | What it is |
|---|---|
| `.claude/settings.json` | registers the hooks |
| `.claude/hooks/` | `standards-gate.sh` and `fallow-gate.sh` before a command, `eslint-fix.sh` after a write |
| `.claude/rules/` | rules that load only for some files: publishing, workflows |
| `.claude/skills/` | `check-ci`, `close-merged-branches`, `open-pr`, `task-gaps`, `verify-change`, `verify-task` |
| `.claude/configs/` | the LM Studio configuration and `gpu-power.sh` |
