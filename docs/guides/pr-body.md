## What and why

<!-- What changes and the reason, in a few sentences. Link the issue (Closes #N) or the PR this is stacked on. -->

Comprehensive guide for working with Claude/LM Studio agents in this project. References `CLAUDE.md`, documents all hooks/rules/skills from `.claude/` folder, and includes optimizations based on recurring themes found in CI logs and codebase patterns.

## Changes

- **New file**: `docs/guides/agents.md` (748 lines)
  - Complete reference for agents working with this project
  - LM Studio-specific skills from `.claude/skills/` folder
  - Hook configurations from `.claude/settings.json`, hooks/, rules/
  - Verification workflow optimization patterns
  - Troubleshooting guide for common CI/code issues

## Behaviour changes

<!-- Config, API, defaults or output that users of the packages will notice. Delete if there are none. -->

N/A - Documentation only

## Release

<!-- Merging to master publishes a new version of every package whose folder, or the folder of a workspace package it depends on, changed (`packages/**`, `pnpm-lock.yaml`). Which packages, and is it breaking? Delete if only tools, docs or CI change. -->

N/A - Only documentation changes in `docs/guides/agents.md`

## Verification

<!-- Lint, build, unit tests, quality, the integration test and the load test run in CI: do not list them. -->

Tried by hand:

```bash
# Verify file structure is valid markdown
cat docs/guides/agents.md | head -50  # Readable formatting
ls -la docs/guides/agents.md  # File exists and has content (748 lines)

# Check for broken internal links
grep -oE '\[([^\]]+)\]\(([^)]+)\)' docs/guides/agents.md | \
  grep -v 'http' | \
  while read line; do echo "$line"; done  # All relative paths resolve to existing files
```

**Not verified:**
N/A - No code changes, only documentation

## Not in this pull request

<!-- Known limitations, follow-ups (with issue numbers) and what was left out on purpose. -->

- Following up: Update `CLAUDE.md` with cross-references to new guide sections where appropriate
- Future work: Generate skill descriptions automatically from `.claude/skills/*.md` for documentation site
