# Agents Guide

This guide documents the complete setup for working with **Claude** and **LM Studio** in this project, including all `.claude/` folder configurations (hooks, rules, skills), LM Studio local model support via Bionic MCP Server, optimizations based on recurring themes found in the codebase, and clear instructions for using skills with both Claude's native models AND your local LM Studio models.

---

## Key Questions Answered

### ✅ Can I use the same skills with both LM Studio and Claude?

**YES**, but they use different model routing strategies:

| Scenario | Model Source | Example Models Used |
|----------|--------------|---------------------|
| **Claude Code CLI** | Claude's native API (paid) | Sonnet 3.5, Haiku, Opus (as defined in SKILL.md) |
| **LM Studio + Bionic MCP** | Your local models (free/open-source) | Qwen3.5 9B (small), Gemma4 26B (large) |
| **Hybrid** | Choose via config | Override per-skill or globally in `bionic-mcp-config.json` |

### ✅ Which model is used when?

The Bionic MCP Server automatically selects the appropriate model based on:

1. **Configuration file**: `bionic-mcp-config.json` defines skill-to-model mappings
2. **Skill complexity**: Simple tasks → Qwen3.5 9B; Complex reasoning → Gemma4 26B
3. **User override**: You can change models per-skill or set a default

### ✅ How do I switch between Claude and LM Studio?

**For Claude Code CLI:**
- Skills use the model specified in each `SKILL.md` file (sonnet, haiku, opus)
- No additional configuration needed - Claude's native MCP integration handles this

**For LM Studio + Bionic MCP Server:**
1. Install Bionic MCP Server plugin in LM Studio
2. Copy `.claude/configs/bionic-mcp-config.json` to your LM Studio MCP config location
3. Ensure Qwen3.5 9B and Gemma4 26B are loaded/available in LM Studio
4. When you call a skill (e.g., "check ci"), Bionic automatically routes it to the configured local model

**To override models:**
- Edit `bionic-mcp-config.json` under `modelsPerSkill` section
- Change any `modelIdentifier` value to your desired local model name in LM Studio

---

## Overview

- **Primary Reference**: [`CLAUDE.md`](../CLAUDE.md) - The authoritative source for all coding conventions, hooks, rules, and workflow requirements
- **Documentation**: [`docs/`](../docs/) - Architecture, behavior, configuration guides
- **LM Studio Configs**: [`.claude/hooks/`, `.claude/rules/`, `.claude/skills/`] - Project-specific hooks, custom rules, and MCP skills for both Claude and LM Studio

---

## Table of Contents

1. [Working with the Codebase](#working-with-the-codebase)
2. [Git Hooks & Standards Gates](#git-hooks--standards-gates)
3. [LM Studio Skills (MCP) - Model Routing Explained](#lm-studio-skills-mcp-model-routing-explained)
4. [How to Use Skills with Both Claude and LM Studio](#how-to-use-skills-with-both-claude-and-lm-studio)
5. [Custom Rules](#custom-rules)
6. [Verification Workflow](#verification-workflow)
7. [Pull Request Best Practices](#pull-request-best-practices)
8. [Optimizations & Patterns](#optimizations--patterns)

---

## Working with the Codebase

### Project Structure

```
node-webserver/
├── packages/
│   ├── node-webserver          # Front server (HTTP/HTTPS, express apps)
│   ├── node-webserver-cli      # CLI wrapper and service generator
│   └── ...                     # Other packages in workspace
├── tools/                       # Internal tools, load tests (k6), versioning
├── docs/                        # VitePress documentation site
├── .claude/                     # LM Studio specific configs (hooks, rules, skills) - shared with Claude
├── .github/workflows/           # CI pipelines
└── CLAUDE.md                    # Main agent reference document
```

### Commands Reference

```bash
# Installation & Build
pnpm install --frozen-lockfile
pnpm build              # Build all packages in dependency order
pnpm lint               # ESLint with prettier (flat config)
pnpm quality            # Falllow audit with test coverage
pnpm test               # Unit tests
pnpm test:integration   # Integration test (start server types)
pnpm load-test          # k6 load testing (requires k6 or Docker)

# Documentation
pnpm docs:dev           # Local dev server for docs site
pnpm docs:build         # Build static site to docs/.vitepress/dist
```

**Important**: Never run `prettier --write` - it ignores the 160-column limit. Use `pnpm exec eslint --fix <paths>` instead.

---

## Git Hooks & Standards Gates

### Pre-Tool-Use Hooks (`.claude/settings.json`)

Two hooks run **before every tool use** that matches their criteria:

#### 1. `standards-gate.sh`
```bash
.claude/hooks/standards-gate.sh
```

**Purpose**: Enforce project standards that ESLint cannot see.

**Blocks**:
- ❌ `prettier --write` - ignores 160-column limit
- ❌ Pushing to `master` branch directly
- ❌ PR comments via CLI (`gh pr comment`, `gh pr review`)
- ❌ Using `--no-verify` flag on git commands
- ❌ Layout violations (checked by `tools/dist/scripts/check-layout.js`)

**Requirements**: Needs `jq` on PATH. Skips silently if missing.

#### 2. `fallow-gate.sh`
```bash
.claude/hooks/fallow-gate.sh
```

**Purpose**: Audit code quality before commits/pushes using [Fallow](https://github.com/Koeroesi86/fallow).

**Blocks on**:
- Complexity violations (cyclomatic >20, cognitive >15, CRAP >30)
- Unused files/exports/dependencies
- Cross-boundary imports that violate `.fallowrc.jsonc` rules
- Duplicate code patterns

**Requirements**: Needs `jq` and `pnpm` on PATH. Skips silently if missing.

### Post-Tool-Use Hooks

#### 3. `eslint-fix.sh` (Write/Edit hooks)
```bash
.claude/hooks/eslint-fix.sh
```

**Purpose**: Auto-format TypeScript files written by Claude with ESLint + Prettier.

**Triggered on**: File write/edit operations matching "Edit|Write" pattern.

**Behavior**: Only runs on `.ts` files in project directory, pipes to `eslint --fix`.

---

## LM Studio Skills (MCP) - Model Routing Explained

The project defines 6 specialized skills for different workflow stages. These are configured as MCP tools via the `.claude/skills/` folder and can be run with **local models** through the Bionic MCP Server in LM Studio, OR with Claude's native models when using Claude Code CLI.

### How Model Routing Works

```
┌─────────────────────────────────────────────────────────────┐
│                    When you call a skill                     │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────────────┬─────────────────────────────────────┐ │
│  │   Input          │   Model Selection Logic             │ │
│  ├──────────────────┼─────────────────────────────────────┤ │
│  │ "check ci"       │ Claude Code CLI → SKILL.md model    │ │
│  │                  │ (sonnet/haiku/opus)                 │ │
│  │                  │                                     │ │
│  │ "check ci"       │ LM Studio + Bionic MCP              │ │
│  │                  │ → bionic-mcp-config.json model      │ │
│  │                  │ (qwen3.5-9b/gemma-4-26b)           │ │
│  └──────────────────┴─────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

### Configuration Files Reference

| File | Purpose | Used By |
|------|---------|---------|
| [`docs/guides/agents.md`](./agents.md) | This guide - documentation for all agents | Humans |
| [`.claude/skills/*.SKILL.md`](.claude/skills/) | Skill definitions (name, description, default model, allowed tools) | Claude Code CLI, Bionic MCP discovery |
| [`.claude/configs/bionic-mcp-config.json`](.claude/configs/bionic-mcp-config.json) | **LM Studio only** - maps skills to local models | LM Studio + Bionic MCP Server |
| [`.claude/configs/skill-models.jsonc`](.claude/configs/skill-models.jsonc) | Human-readable documentation of skill-to-model rationale | Humans reading configs |
| [`docs/agents-refactor.md`](./agents-refactor.md) | Alternative format for LM Studio reference (optional) | LM Studio users |

### Available Skills & Model Assignments

#### Claude Code CLI (Default Models from SKILL.md)

| Skill | Trigger Phrase | Default Model (Claude) | Purpose |
|-------|---------------|------------------------|---------|
| [`check-ci`](#1-check-ci) | "ci failed", "check ci", "/check-ci" | Sonnet 3.5 | Diagnose CI failures and report root causes |
| [`close-merged-branches`](#2-close-merged-branches) | "delete merged branches", "prune branches" | Haiku | Find local branches that can be safely deleted after PR merge |
| [`open-pr`](#3-open-pr) | "open pr", "create pr", "/open-pr" | Sonnet 3.5 | Create PR with filled template, package publishing info |
| [`task-gaps`](#4-task-gaps) | "task gaps", "/task-gaps" | Opus | Review GitHub issues for ambiguities/gaps before implementation |
| [`verify-change`](#5-verify-change) | "verify", "verify change", "/verify-change" | Sonnet 3.5 | Run required checks (lint, build, test, integration) |
| [`verify-task`](#6-verify-task) | "verify task", "/verify-task" | Opus | Gap analysis comparing branch against GitHub issue requirements |

#### LM Studio + Bionic MCP Server (Local Models from bionic-mcp-config.json)

| Skill | Trigger Phrase | Local Model (LM Studio) | Purpose |
|-------|---------------|------------------------|---------|
| [`check-ci`](#1-check-ci) | "ci failed", "check ci", "/check-ci" | **Qwen3.5 9B** | Diagnose CI failures and report root causes |
| [`close-merged-branches`](#2-close-merged-branches) | "delete merged branches", "prune branches" | **Qwen3.5 9B** | Find local branches that can be safely deleted after PR merge |
| [`open-pr`](#3-open-pr) | "open pr", "create pr", "/open-pr" | **Gemma4 26B** | Create PR with filled template, package publishing info |
| [`task-gaps`](#4-task-gaps) | "task gaps", "/task-gaps" | **Gemma4 26B** | Review GitHub issues for ambiguities/gaps before implementation |
| [`verify-change`](#5-verify-change) | "verify", "verify change", "/verify-change" | **Qwen3.5 9B** | Run required checks (lint, build, test, integration) |
| [`verify-task`](#6-verify-task) | "verify task", "/verify-task" | **Gemma4 26B** | Gap analysis comparing branch against GitHub issue requirements |

### Model Assignment Rationale

#### Qwen3.5 9B — Small Model Tasks ✅

These skills benefit from tool execution and have straightforward reasoning patterns:

1. **check-ci** → Parses CI logs, identifies errors, suggests fixes
   - Tool use compensates for lighter reasoning model
   - Log parsing is pattern-matching, not deep reasoning
   - Clear structure of CI failures makes this deterministic

2. **close-merged-branches** → Extracts branch info from script output
   - Simple text extraction and formatting
   - No complex decision-making needed - script tells you what's merged
   - Straightforward JSON parsing

3. **verify-change** → Runs verification commands (lint, build, test)
   - Command execution + result reporting
   - Clear pass/fail outcomes, minimal ambiguity
   - Binary results (pass or fail) don't need complex reasoning

#### Gemma4 26B — Large Model Tasks 🧠

These skills require multi-step reasoning and judgment:

1. **task-gaps** → Reviews GitHub issues for ambiguities/inconsistencies/gaps
   - Needs to analyze requirements against current codebase
   - Detects subtle logical inconsistencies across multiple sources
   - Multi-step analysis with unclear boundaries (ambiguity detection)

2. **open-pr** → Creates PRs with package publishing logic
   - Must understand dependency trees (which packages publish when others change)
   - Accurate template filling with conditional sections based on changed files
   - Deterministic output required for CI compatibility
   - Package dependency matrix requires careful reasoning

3. **verify-task** → Compares branch against issue requirements
   - Judge each requirement as ✅ Done / ⚠️ Partial / ❌ Missing
   - Read tests to verify implementation completeness
   - Complex judgment calls across multiple files and sources
   - Requires understanding of acceptance criteria vs. actual code

### Quick Setup in LM Studio (for Local Models)

```bash
# 1. Ensure both models are loaded in LM Studio
cd /home/krisz/Development/node-webserver

# 2. Install Bionic MCP Server plugin in LM Studio
#    - Go to Settings → Plugins → Search "Bionic" → Install
#    - Enable the plugin and restart

# 3. Configure MCP server (LM Studio → Settings → MCP Servers)
{
  "name": "bionic-node-webserver",
  "command": "/path/to/bionic-mcp-server-binary",
  "configPath": "/home/krisz/Development/node-webserver/.claude/configs/bionic-mcp-config.json"
}

# 4. Restart LM Studio MCP servers
```

**See `.claude/configs/README.md` for detailed setup steps.**

### Model Override Strategy (How to Customize)

If you want to use different models than the defaults in `bionic-mcp-config.json`:

1. **Edit** `.claude/configs/bionic-mcp-config.json`
2. **Find** your skill in `modelsPerSkill` section:
   ```jsonc
   "skill-name": {
     "modelIdentifier": "qwen3.5-9b",  // Change this
     "reasoning": "Explanation of why this model is chosen"
   }
   ```
3. **Update** `modelIdentifier` to your desired LM Studio model name (case-sensitive)
4. **Restart** LM Studio MCP servers

**Available models in your LM Studio instance:** Run `/bionic list-models` or check LM Studio's model list UI.

---

## How to Use Skills with Both Claude and LM Studio

### Scenario 1: Using Claude Code CLI (Native Models)

When you run Claude Code CLI, skills use the models defined in each `SKILL.md` file:

```bash
# Example workflow using Claude's native models
cd /home/krisz/Development/node-webserver

# This uses Sonnet 3.5 as defined in SKILL.md for check-ci
echo "ci failed" | claude-code --prompt "Check why CI is failing"

# This uses Haiku (defined in close-merged-branches/SKILL.md)
echo "delete merged branches" | claude-code --prompt "Find and delete merged local branches"

# This uses Opus for complex reasoning tasks
echo "task gaps #123" | claude-code --prompt "Review issue #123 for ambiguities before I start work"
```

**No additional configuration needed.** Skills automatically use the models specified in `SKILL.md` files.

### Scenario 2: Using LM Studio + Bionic MCP (Local Models)

When you have Bionic MCP Server configured with `bionic-mcp-config.json`, skills route to your local models:

```bash
# Same commands, but different models now!
cd /home/krisz/Development/node-webserver

# This uses Qwen3.5 9B (from bionic-mcp-config.json) instead of Sonnet
echo "ci failed" | claude-code --prompt "Check why CI is failing"
# OR via LM Studio chat: type "check ci" in the LM Studio chat interface

# This uses Qwen3.5 9B (from bionic-mcp-config.json) instead of Haiku  
echo "delete merged branches" | claude-code --prompt "Find and delete merged local branches"

# This uses Gemma4 26B (from bionic-mcp-config.json) instead of Opus
echo "task gaps #123" | claude-code --prompt "Review issue #123 for ambiguities before I start work"
```

**Configuration required:** Bionic MCP Server installed with `bionic-mcp-config.json` loaded.

### Scenario 3: Hybrid Mode (Choose per Session)

You can use **either Claude's native models OR LM Studio local models** depending on which MCP server is active in your session:

| Active MCP | Skills Use | Cost | Speed |
|------------|-----------|------|-------|
| GitHub + Claude native | Native Claude models | Paid | Fast (cloud) |
| Bionic MCP with config.json | Local LM Studio models | Free | Slower (local inference) |
| Both configured | Depends on which is called first | Varies | Varies |

**Tip:** In LM Studio, you can have multiple MCP servers. The system uses the first matching server when a skill is called.

---

## Custom Rules

### 1. versions-and-publishing.md

**Location**: `.claude/rules/versions-and-publishing.md`  
**Paths**: `packages/**`, `pnpm-lock.yaml`, version scripts, publish workflow

**Key Rules**:
- ❌ Never edit package's `version` or `gitHead` - pipeline stamps them (`tools/src/scripts/version.ts`)
- Keep unrelated edits out of `packages/**` folder changes (publishes)
- `publish.yml` runs twice daily and by hand; keep it unchanged

### 2. workflows.md

**Location**: `.claude/rules/workflows.md`  
**Paths**: `.github/` directory

**Key Rules**:
- ✅ Pin actions to full commit SHA with version comment: `uses: owner/action@<sha> # v1.2.3` (never just `# v1`)
- Add `permissions: contents: read` at top level; wider permissions on jobs that need them (with why)
- Use `persist-credentials: false` on every checkout
- Never interpolate untrusted input into `run:` lines; pass through `env:` instead
- Run `zizmor .github` before workflow changes (offline works)
- No bypass flags (`--no-verify`, `continue-on-error`) unless explained in comment

---

## Verification Workflow

### Pre-Commit Checklist

Before running `git commit`:

1. **Run verification checks**:
   ```bash
   pnpm lint
   pnpm build
   pnpm quality
   pnpm test:integration
   ```

2. **If request path changed** (packages in `src/**`, workers, lambdas):
   - Add k6 scenario to `tools/src/k6` or provide stated reason
   - Nothing extra per request in front process

3. **Documentation updates**:
   - Changed options/defaults/headers/message types → update READMEs and doc comments

4. **Code style**:
   - Kebab-case filenames
   - One function per file in `utils/` or domain folders
   - Types in `types/`, constants in `constants/`
   - No `any` casts, flat conditions, no commented-out code

5. **Dependencies**:
   - New workspace:* dependency → add to `.fallowrc.jsonc` boundaries section

### Before Pushing

1. Run `git commit` (standards-gate and fallow-gate hooks will audit)
2. If hooks block: fix issues before retrying, never use `--no-verify`

### Creating PRs

Run `open-pr` skill with:
```bash
# Or manually:
gh pr create --base <target> --title "Title" --body-file /path/to/body.md
```

The skill ensures all template sections are filled and package publishing is correct.

---

## Pull Request Best Practices

### Title Convention

- **Format**: Imperative sentence, no prefix, no issue number (GitHub adds it)
- **Examples**:
  - ✅ "Add compression middleware for worker servers"
  - ✅ "Cancel a request that exceeds the timeout threshold"
  - ❌ "feat: Add new feature (#123)"
  - ❌ "[WIP] Implement something"

### Code Style

| Rule | Enforcement |
|------|-------------|
| No `any` type (lint fails) | ESLint |
| No casts to bypass compiler | TypeScript strict mode |
| Prefer `undefined` over `null` | Conventional choice |
| Keab-case filenames | fallow-gate.sh check |
| One function per file in domain folders | fallow-gate.sh + convention |

### Never Push Directly to Master

- All PRs must come from a branch off `master`
- No merge or repo setting changes unless explicitly requested
- Use `git push -u origin HEAD`, never `push: master`

### One Change Per PR

- Follow-ups, tech debt, and request-side mirrors get their own issues
- Link under "Not in this pull request" section with issue numbers
- Branch history should remain meaningful (squash debug/calibration commits)

---

## Optimizations & Patterns

Based on recurring themes found in the codebase and CI:

### 1. Load Test Stability Issues

**Problem**: Windows/macOS load test comparisons are noisy due to runner variance.

**Optimization**:
- Treat informational comparisons as such; don't block merges on noise
- Stabilize before adding checks, not after (see #296)
- Use `MAIN_ONLY=1` when testing without front process overhead
- Document thresholds and expected variance in `tools/README.md`

### 2. CI Failure Diagnosis Pattern

**Common Pitfalls**:
- Cascade errors (fix first real error, not downstream failures)
- Jobs that never started = invalid YAML or failed dependency job
- Load tests failing due to missing k6/Docker locally

**Optimized Workflow**:
```bash
# Get the run and commit it ran on
RUN_ID=$(gh pr checks | grep -oE '[0-9]+')
git log origin/master..HEAD --format=%B  # Check which commit actually ran

# Find failed jobs
gh run view $RUN_ID --json jobs -q '.jobs[]|select(.conclusion=="failure")...'

# Compare with master baseline
git worktree add ../base master && \
  (cd ../base && pnpm install && pnpm build)
```

### 3. Flaky Test Detection

**Symptoms**: Test passes only on retry via `jest-retry.js`

**Action**:
1. Check the retry log for actual differences
2. Look for timing dependencies or runner speed issues
3. Fix test to not depend on machine speed (no fixed sleeps)
4. If genuinely flaky: add jitter, increase timeout, mock unstable inputs

### 4. Code Organization Patterns

**Successful Pattern**: Domain folders with barrel exports

```typescript
// ✅ Preferred over packages:
const response = await fetch(url);
if (!response.ok) throw new Error(`HTTP ${response.status}`);

// ❌ Don't wrap in try/catch then check status
try {
  const response = await fetch(url);
} catch (e) {
  // This loses the response code info
}
```

**Stream Body Handling**:
- Request bodies streamed in parts with flow control for memory safety
- Big responses (>8 MiB) skip server, hand socket directly to worker
- Stalled uploads timeout after `limitResponseTimeout` (60s default)

### 5. Front Process Optimization Rules

**Golden Rule**: Nothing per request that can be done behind the front process

**Measurement Pattern**:
```bash
# Before adding per-request work:
SERVER_ENV='ACCESS_LOGS=1 MAIN_ONLY=1' K6_PREFIX='taskset -c 3' \
node tools/dist/scripts/compare-with-base.js ../base . 3 15s 10s
```

**What to measure**:
- Per-request memory impact
- Event loop delay
- Latency increase
- Front process restart frequency

### 6. Configuration Changes Handling

**Watched Files**:
- `configuration.js` / `configuration.json`
- Server files listed in `servers` array (paths)
- Worker lambda root directories
- Certificate paths for HTTPS servers

**Reload Behavior**:
- New configuration checked before applied
- Wrong config: running servers keep serving, errors logged
- Front process count change: restart all fronts together
- Version mismatch: primary detects new version, restarts into it

---

## Quick Reference Cards

### Hook Commands

```bash
# Before every tool use (prevents standards violations)
.claude/hooks/standards-gate.sh  # Blocks prettier --write, master push, PR comments

.claude/hooks/fallow-gate.sh     # Audit code quality before commit/push

# After file edits (auto-format TypeScript)
.claude/hooks/eslint-fix.sh       # Runs eslint --fix on .ts files
```

### Skill Triggers with Model Information

| Goal | Command | Claude Model | LM Studio Local Model |
|------|---------|--------------|----------------------|
| Fix CI failure | `check ci` | Sonnet 3.5 (SKILL.md) | Qwen3.5 9B (bionic-mcp-config.json) |
| Delete merged branches | `delete merged branches` | Haiku (SKILL.md) | Qwen3.5 9B (bionic-mcp-config.json) |
| Create PR | `open pr` | Sonnet 3.5 (SKILL.md) | Gemma4 26B (bionic-mcp-config.json) |
| Review issue before work | `task gaps #N` | Opus (SKILL.md) | Gemma4 26B (bionic-mcp-config.json) |
| Run checks before done | `verify change` | Sonnet 3.5 (SKILL.md) | Qwen3.5 9B (bionic-mcp-config.json) |
| Check requirement completeness | `verify task` | Opus (SKILL.md) | Gemma4 26B (bionic-mcp-config.json) |

### Common Git Patterns

```bash
# Never push to master directly
git fetch && git branch origin/master
git checkout -b feature-branch
# ... work ...
git commit -m "Add feature"  # Hooks run here

# Find which commits ran in CI
gh run list --branch feature-branch --limit 5
gh run view <run-id> --json headSha

# Compare with master baseline for load tests
git worktree add ../base master && \
  (cd ../base && pnpm install && pnpm build)
```

### Fallow Audit Commands

```bash
# Standard audit
pnpm fallow

# With coverage (quality checks)
pnpm quality

# CI version (more strict boundaries)
pnpm test:coverage  # Uses .fallowrc.ci.jsonc
```

---

## Troubleshooting

### "standards-gate" blocks command

**Common causes**:
- Used `prettier --write` instead of `eslint --fix`
- Pushed to master branch
- Skipped checks with `--no-verify`
- Added file not in barrel export (check domain folder)

**Fix**: Review blocked reason, correct approach, retry without bypass flags.

### "fallow-gate" blocks commit

**Common causes**:
- Function complexity exceeds limits (CRAP >30)
- Unused exports/files/dependencies detected
- Circular imports between packages
- Missing barrel export for new file

**Fix**: Run `pnpm fallow` to see detailed report, fix violations before retry.

### CI failing on load test only

**Diagnosis**:
```bash
# Check which scenario and OS
gh run view <run-id> --job <load-test-job> --log-failed | grep -A5 "scenario"

# Compare thresholds with master baseline
node tools/dist/scripts/compare-with-base.js ../base . 3 15s 10s
```

**Action**: Determine if failure is actual regression or runner noise (Windows/macOS comparisons are informational and noisy).

### Test passes only on retry

**Diagnosis**: Check `jest-retry.js` output logs for timing differences between first attempt and retry.

**Fix**: Remove fixed sleeps, add jitter to timeouts, mock unstable external inputs, increase timeout appropriately.

---

## Appendix: File Locations Quick Reference

| Path | Description |
|------|-------------|
| `/CLAUDE.md` | Main agent reference document (this project's conventions) |
| `/docs/` | VitePress documentation site source |
| `/docs/guides/agents.md` | This file - complete agent configuration guide |
| `/.claude/settings.json` | LM Studio hooks configuration |
| `/.claude/hooks/standards-gate.sh` | Enforces project standards (pre-commit) |
| `/.claude/hooks/fallow-gate.sh` | Fallow code quality audit (pre-push) |
| `/.claude/hooks/eslint-fix.sh` | Auto-format TypeScript files (post-write) |
| `/.claude/rules/versions-and-publishing.md` | Publishing and version conventions |
| `/.claude/rules/workflows.md` | GitHub Actions security rules |
| `/docs/guides/architecture.md` | System architecture documentation |
| `/docs/guides/behaviour.md` | Failure modes and behavior under load |
| `/docs/guides/configuration.md` | Configuration options reference |

---

## Related Documentation

- [`CLAUDE.md`](../CLAUDE.md) - The source of truth for all conventions
- [`.github/pull_request_template.md`](/.github/pull_request_template.md) - PR template format
- [`tools/README.md`](/tools/README.md) - Versioning and load test documentation
- [Packages README](packages/node-webserver/README.md) - Full server API reference

---

**Last Updated**: 2026-12-02  
**Maintained by**: Project maintainers via CI hooks and verification skills  
<EOF>