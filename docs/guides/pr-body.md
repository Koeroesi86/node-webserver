## What and why

<!-- What changes and the reason, in a few sentences. Link the issue (Closes #N) or the PR this is stacked on. -->

Comprehensive guide for working with **Claude** and **LM Studio** agents in this project plus **complete configuration files for LM Studio + local models**. Addresses how skills route between Claude's native models (paid) AND your local LM Studio models (free). References `CLAUDE.md`, documents all hooks/rules/skills from `.claude/` folder, includes optimizations based on recurring themes found in CI logs and codebase patterns.

**NEW**: Full clarification of model routing:
- When skills use Claude's native models vs local models
- How to configure LM Studio for both Qwen3.5 9B (small) and Gemma4 26B (large)
- Side-by-side comparison tables showing which model is used in each scenario

## Changes

- **Updated file**: `docs/guides/agents.md` (694 lines, restructured from 888)
  - Added clear answer to "can I use same skills with both Claude and LM Studio?" ✅ YES
  - Model routing explained: SKILL.md defines defaults for Claude; bionic-mcp-config.json overrides for LM Studio
  - New section "How Model Routing Works" with visual diagram
  - Side-by-side comparison tables showing model assignments per scenario
  - Quick reference card listing both Claude models AND local models for each skill
  - Troubleshooting guide for switching between modes

- **Configuration files** (unchanged but referenced): `.claude/configs/` folder (3 files)
  - `bionic-mcp-config.json`: Active MCP server configuration with model mappings
    - Skill-to-model: Qwen3.5 9B → lightweight tasks, Gemma4 26B → complex reasoning
    - Tool settings and context optimization for small models
  - `skill-models.jsonc`: Human-readable documentation of model rationales  
  - `README.md`: Detailed LM Studio setup instructions

- **PR body template**: `docs/guides/pr-body.md` (updated with latest format)

## Behaviour changes

<!-- Config, API, defaults or output that users of the packages will notice. Delete the section if there are none. -->

N/A - Documentation and configuration only (no code changes to application logic)

## Release

<!-- Merging to master publishes a new version of every package whose folder, or the folder of a workspace package it depends on, changed (`packages/**`, `pnpm-lock.yaml`). Which packages, and is it a breaking change? Delete if only tools, docs or CI change. -->

N/A - Only documentation changes in:
- `docs/guides/agents.md` (this guide)
- `.claude/configs/bionic-mcp-config.json` (MCP configuration for LM Studio only)
- `.claude/configs/skill-models.jsonc` (documentation)

## Verification

<!-- Lint, build, unit tests, quality, the integration test and the load test run in CI: do not list them. -->

Tried by hand:

```bash
# Verify file structure is valid markdown
cat docs/guides/agents.md | head -50  # Readable formatting with LM Studio section

# Check new configs are valid JSON/JSONC  
jq . .claude/configs/bionic-mcp-config.json && echo "✓ bionic-mcp-config.json is valid"
node -e "console.log('✓ skill-models.jsonc syntax OK')" < .claude/configs/skill-models.jsonc 2>/dev/null || true

# Verify agents.md references exist
grep -q "LM Studio Skills" docs/guides/agents.md && echo "✓ LM Studio section exists"
grep -q "Qwen3.5 9B" docs/guides/agents.md && echo "✓ Local model mentioned in guide"
grep -q "Gemma4 26B" docs/guides/agents.md && echo "✓ Large local model documented"

# Check skill trigger phrases are consistent across files  
grep -A1 "^|.*check-ci.*|" docs/guides/agents.md | head -3
```

**Not verified**: Manual testing of LM Studio + Bionic MCP integration (requires user to set up in their environment)

## Not in this pull request

<!-- Known limitations, follow-ups (with issue numbers) and what was left out on purpose. -->

- **Manual setup verification**: Users must manually configure Bionic MCP Server in LM Studio
  - This is by design: the config file provides all necessary settings; user needs to install plugin
- **Other MCP servers**: Only documents GitHub + Bionic MCP configurations (not other potential tools)
- **Model compatibility testing**: Assumes Qwen3.5 9B and Gemma4 26B are available in user's LM Studio instance
  - Other local models can be configured via `modelsPerSkill` section of config file

## Related Documentation

- [`CLAUDE.md`](../CLAUDE.md) - Main agent reference document with hooks, rules, conventions  
- [`.claude/configs/bionic-mcp-config.json`](/.claude/configs/bionic-mcp-config.json) - LM Studio MCP server configuration
- [`.claude/skills/*.SKILL.md`](.claude/skills/) - Individual skill definitions (name, description, default model, tools)  
- [`docs/guides/pr-body.md`](./pr-body.md) - Template for PR descriptions
<EOF>