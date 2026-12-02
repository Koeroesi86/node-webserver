# Local agents (LM Studio, Bionic)

The skills in `.claude/skills/` are plain markdown, so a local model can follow them too: Claude Code runs them with the model named in `SKILL.md`. Bionic looks for skills in `.agents/skills/`, which is a symlink to `.claude/skills/` (one copy, no drift); a client without skill support needs the file put in front of the model. The model is chosen in the client's interface.

A skill that runs `pnpm`, `git` or `gh` needs a tool that runs commands, see below; the extra keys of the Claude Code frontmatter (`model`, `allowed-tools`) mean nothing to Bionic.

## Which model for a skill

A suggestion, not a setting. The small model fits the skills that run a command and report the result, the large one those that judge.

| Skill | Claude Code (`model:` in `SKILL.md`) | Local suggestion |
|---|---|---|
| `check-ci` | sonnet | small (qwen3.5-9b) |
| `close-merged-branches` | haiku | small (qwen3.5-9b) |
| `verify-change` | sonnet | small (qwen3.5-9b) |
| `open-pr` | sonnet | large (gemma-4-26b) |
| `task-gaps` | opus | large (gemma-4-26b) |
| `verify-task` | opus | large (gemma-4-26b) |

## Give the model the repository

A client such as Bionic or LM Studio takes MCP servers (Bionic: Custom MCP, connection "On this computer"). Without one the model cannot read files:

| Field | Value |
|---|---|
| Command | the absolute path of [`.claude/configs/mcp-filesystem.sh`](https://github.com/Koeroesi86/node-webserver/blob/master/.claude/configs/mcp-filesystem.sh) in your checkout |
| Arguments | none |

The script puts the newest Node 24 of nvm on the `PATH` and starts `@modelcontextprotocol/server-filesystem` for the repository it sits in. A plain `npx` as the command fails with `spawn npx ENOENT`: a desktop client does not get the `PATH` of your shell profile.

This server only reads and writes files. `pnpm`, `git` and `gh` need a shell server, which gives the model the run of the machine: add one only when you accept that. Then tell the model to read `AGENTS.md` and the `SKILL.md` of the skill.

## Power limit

Local inference runs the GPU at full power. `GPU_POWER_LIMIT` in `.env` (whole watts, empty means off; `.env.example` says how to pick one) is applied by [`gpu-power.sh`](https://github.com/Koeroesi86/node-webserver/blob/master/.claude/configs/gpu-power.sh), NVIDIA only, with `sudo`:

| Command | Does |
|---|---|
| `gpu-power.sh on` | saves the current limit once, applies `GPU_POWER_LIMIT` |
| `gpu-power.sh off` | restores the saved limit |
| `gpu-power.sh status` | current limit, configured value, saved original |

Nothing starts the local client from the repository, so nothing calls the script for you: run `on` before and `off` after a session (`AGENTS.md` tells local agents the same). The limit resets on reboot.
