# Local agents (LM Studio)

The skills in `.claude/skills/` run with Claude's models in Claude Code and with local models in LM Studio through the Bionic MCP server. The skills are the same; only the model differs.

## Which model runs a skill

| Skill | Claude Code (`model:` in `SKILL.md`) | LM Studio (`bionic-mcp-config.json`) |
|---|---|---|
| `check-ci` | sonnet | qwen3.5-9b |
| `close-merged-branches` | haiku | qwen3.5-9b |
| `verify-change` | sonnet | qwen3.5-9b |
| `open-pr` | sonnet | gemma-4-26b |
| `task-gaps` | opus | gemma-4-26b |
| `verify-task` | opus | gemma-4-26b |

The small model gets the skills that run a command or a script and report the result. The large one gets those that judge: gaps in an issue, a branch against its requirements, which packages a change publishes. Change a model in `modelsPerSkill` of [`bionic-mcp-config.json`](https://github.com/Koeroesi86/node-webserver/blob/master/.claude/configs/bionic-mcp-config.json) (the identifier is the name LM Studio shows, case-sensitive) and restart the MCP server.

## Setup

The install steps, the config location and the model rationale are in [`.claude/configs/README.md`](https://github.com/Koeroesi86/node-webserver/blob/master/.claude/configs/README.md) and [`BIONIC_SETUP_GUIDE.md`](https://github.com/Koeroesi86/node-webserver/blob/master/.claude/configs/BIONIC_SETUP_GUIDE.md); they are not repeated here.

## Power limit

Local inference runs the GPU at full power. `GPU_POWER_LIMIT` in `.env` (whole watts, empty means off; `.env.example` says how to pick one) is applied by [`gpu-power.sh`](https://github.com/Koeroesi86/node-webserver/blob/master/.claude/configs/gpu-power.sh), NVIDIA only, with `sudo`:

| Command | Does |
|---|---|
| `gpu-power.sh on` | saves the current limit once, applies `GPU_POWER_LIMIT` |
| `gpu-power.sh off` | restores the saved limit |
| `gpu-power.sh status` | current limit, configured value, saved original |

Nothing starts LM Studio from the repository, so nothing calls the script for you: run `on` before and `off` after a session (`AGENTS.md` tells local agents the same). The limit resets on reboot.
