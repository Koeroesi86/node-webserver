# Agents Guide

This guide documents the complete setup for working with Claude (and compatible agents) in this project, including LM Studio-specific configurations from `.claude/`, relevant documentation references, and optimizations based on recurring themes found in the codebase.

## Overview

- **Primary Reference**: [`CLAUDE.md`](../CLAUDE.md) - The authoritative source for all coding conventions, hooks, rules, and workflow requirements
- **Documentation**: [`docs/`](../docs/) - Architecture, behavior, configuration guides
- **LM Studio Configs**: [`.claude/hooks/`**, `.claude/rules/`, `.claude/skills/`] - Project-specific hooks, custom rules, and MCP skills

---

## Table of Contents

1. [Working with the Codebase](#working-with-the-codebase)
2. [Git Hooks & Standards Gates](#git-hooks--standards-gates)
3. [LM Studio Skills (MCP)](#lm-studio-skills-mcp)
4. [Custom Rules](#custom-rules)
5. [Verification Workflow](#verification-workflow)
6. [Pull Request Best Practices](#pull-request-best-practices)
7. [Optimizations & Patterns](#optimizations--patterns)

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
├── .claude/                     # LM Studio specific configs (hooks, rules, skills)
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

## LM Studio Skills (MCP) with Local Models

The project defines 6 specialized skills for different workflow stages. These are configured as MCP tools in the `.claude/skills/` folder and can be run with **local models** via Bionic MCP Server in LM Studio.

### Configuration Files

See [`.claude/configs/README.md`](.claude/configs/README.md) for full setup instructions.

- **`bionic-mcp-config.json`**: Active MCP server configuration with model mappings
- **`skill-models.jsonc`**: Human-readable documentation of skill-to-model rationale

### Available Skills & Local Model Assignments

| Skill | Trigger Phrase | Default Model (LM Studio) | Purpose |
|-------|---------------|---------------------------|---------|
| [`check-ci`](#1-check-ci) | "ci failed", "check ci", "/check-ci" | **Qwen3.5 9B** | Diagnose CI failures and report root causes |
| [`close-merged-branches`](#2-close-merged-branches) | "delete merged branches", "prune branches" | **Qwen3.5 9B** | Find local branches that can be safely deleted after PR merge |
| [`open-pr`](#3-open-pr) | "open pr", "create pr", "/open-pr" | **Gemma4 26B** | Create PR with filled template, package publishing info |
| [`task-gaps`](#4-task-gaps) | "task gaps", "/task-gaps" | **Gemma4 26B** | Review GitHub issues for ambiguities/gaps before implementation |
| [`verify-change`](#5-verify-change) | "verify", "verify change", "/verify-change" | **Qwen3.5 9B** | Run required checks (lint, build, test, integration) |
| [`verify-task`](#6-verify-task) | "verify task", "/verify-task" | **Gemma4 26B** | Gap analysis comparing branch against GitHub issue requirements |

### LM Studio Setup for Local Models

To use these skills with your local models in LM Studio:

1. **Install the Bionic MCP Server** in LM Studio
2. **Configure model mappings**: See [`.claude/configs/bionic-mcp-config.json`](.claude/configs/bionic-mcp-config.json)
3. **Model assignments by skill type**:
   - **Qwen3.5 9B**: Lightweight tasks (CI diagnosis, branch parsing, command execution)
   - **Gemma4 26B**: Complex reasoning (requirement analysis, gap detection, PR template logic)

### Model Rationale

#### Qwen3.5 9B — Small Model Tasks ✅
These skills benefit from tool execution and have straightforward reasoning:

1. **check-ci** → Parses CI logs, identifies errors, suggests fixes
   - Tool use compensates for lighter reasoning model
   - Log parsing is pattern-matching, not deep reasoning

2. **close-merged-branches** → Extracts branch info from script output
   - Simple text extraction and formatting
   - No complex decision-making needed

3. **verify-change** → Runs verification commands (lint, build, test)
   - Command execution + result reporting
   - Clear pass/fail outcomes, minimal ambiguity

#### Gemma4 26B — Large Model Tasks 🧠
These skills require multi-step reasoning and judgment:

1. **task-gaps** → Reviews GitHub issues for ambiguities/inconsistencies/gaps
   - Needs to analyze requirements against current codebase
   - Detects subtle logical inconsistencies
   - Multi-step analysis with unclear boundaries

2. **open-pr** → Creates PRs with package publishing logic
   - Must understand dependency trees (which packages publish when others change)
   - Accurate template filling with conditional sections
   - Deterministic output for CI compatibility

3. **verify-task** → Compares branch against issue requirements
   - Judge each requirement as ✅ Done / ⚠️ Partial / ❌ Missing
   - Read tests to verify implementation completeness
   - Complex judgment calls across multiple files

### Quick Setup in LM Studio

```bash
# 1. Ensure both models are loaded in LM Studio
cd /home/krisz/Development/node-webserver

# 2. Copy configuration (LM Studio MCP server will auto-detect)
# Or manually configure in your LM Studio MCP settings:
{
  "name": "bionic-node-webserver",
  "command": "/path/to/bionic-mcp-server",
  "configPath": ".claude/configs/bionic-mcp-config.json"
}

# 3. Restart LM Studio MCP servers
```

**See `.claude/configs/README.md` for detailed setup steps.**

### Skills Documentation (continued below)

---

## Working with the Codebase

### Available Skills

| Skill | Trigger Phrase | Model | Purpose |
|-------|---------------|-------|---------|
| [`check-ci`](#1-check-ci) | "ci failed", "check ci", "/check-ci" | Sonnet | Diagnose CI failures and report root causes |
| [`close-merged-branches`](#2-close-merged-branches) | "delete merged branches", "prune branches" | Haiku | Find local branches that can be safely deleted after PR merge |
| [`open-pr`](#3-open-pr) | "open pr", "create pr", "/open-pr" | Sonnet | Create PR with filled template, package publishing info |
| [`task-gaps`](#4-task-gaps) | "task gaps", "/task-gaps" | Opus | Review GitHub issues for ambiguities/gaps before implementation |
| [`verify-change`](#5-verify-change) | "verify", "verify change", "/verify-change" | Sonnet | Run required checks (lint, build, test, integration) |
| [`verify-task`](#6-verify-task) | "verify task", "/verify-task" | Opus | Gap analysis comparing branch against GitHub issue requirements |

### 1. check-ci

**Purpose**: Diagnose CI failures for the current branch or a specific run link.

**Workflow**:
1. Find the failing run (from URL, `gh pr checks`, or `gh run list`)
2. Get failed jobs: `gh run view <run> --json jobs -q '.jobs[]|select(.conclusion=="failure")...'`
3. Read failure logs: `gh run view <run> --job <id> --log-failed | tail -150`
4. Classify and compare with same job on `master`:
   - **lint/build/fallow**: reproduce locally (`pnpm lint`, `pnpm quality`)
   - **test**: check if flaky (passes only on retry via `jest-retry.js`)
   - **load test**: identify scenario, threshold, OS; Windows/macOS are informational and noisy
   - **workflow**: validate with `zizmor .github`

**Report Structure**:
- Failing job name/step
- Error line number
- Whether cause is the change or runner noise
- Suggested fix
- What could not be reproduced (e.g., no k6/Docker locally)

### 2. close-merged-branches

**Purpose**: Find local branches whose PRs are merged and can be safely deleted.

**Script Location**: `tools/src/scripts/close-merged-branches.js`

**Usage**:
```bash
# Check which are merged (without deletion)
GH_TOKEN="$(gh auth token)" \
GITHUB_REPOSITORY="$(gh repo view --json nameWithOwner -q .nameWithOwner)" \
node tools/dist/scripts/close-merged-branches.js

# Delete merged branches only if you want to delete them
GH_TOKEN="..." GITHUB_REPOSITORY="..." node tools/dist/scripts/close-merged-branches.js --delete
```

**Notes**:
- Requires Node 24 and pnpm in PATH (prefix with export path if needed)
- Leave `--delete` out when only asking which branches are merged
- Script decides what is "merged" - don't work it out yourself
- If script fails, show error and delete nothing

### 3. open-pr

**Purpose**: Create a properly formatted pull request for the current branch.

**Prerequisites**:
- ✅ Branch must be off `master` (not pushing to master)
- ✅ One change per PR only
- ✅ Stack on another branch if applicable (use as `--base`)

**Required Checks Before Opening**:
1. `pnpm lint`
2. `pnpm build`
3. `pnpm quality` (unit tests + coverage + fallow audit)
4. `pnpm test:integration`
5. Load test if request path changed (`packages/node-webserver/src/**`, `node-worker/**`)
6. Workflow changes also need `zizmor .github`

**PR Template Sections** (from `.github/pull_request_template.md`):
- **What and why**: Changes + reason, link issue (`Closes #N`) or stacked PR
- **Changes**: One line per file changed
- **Behaviour changes**: Config/API/defaults users notice; delete if none
- **Release**: Which packages publish (see table below), breaking? Delete for tools/docs/.github/
- **Verification**: What tried by hand (**do not list CI checks**)
- **Not verified**: What CI doesn't cover and wasn't tried locally, or "nothing"
- **Not in this pull request**: Follow-ups with issue numbers

**Package Publishing Matrix**:
| Changed | Publishes |
|---------|-----------|
| `node-worker` | node-worker, node-worker-express, node-lambda-invoke, node-webserver, node-webserver-cli |
| `node-worker-express`, `node-lambda-invoke` | itself, node-webserver, node-webserver-cli |
| `node-webserver` | itself, node-webserver-cli |
| `node-webserver-cli` | itself |
| `pnpm-lock.yaml` | Packages whose dependencies changed + their dependents |

**Opening Steps**:
1. Title = squash commit (imperative, no prefix/number): "Add ...", "Cancel a request that ..."
2. Run missing checks with `verify-change` skill
3. If request path changed: run load test comparison with base
   ```bash
   git worktree add ../base master && \
     (cd ../base && pnpm install --frozen-lockfile && pnpm build)
   SERVER_PREFIX='taskset -c 0-2' K6_PREFIX='taskset -c 3' \
   node tools/dist/scripts/compare-with-base.js ../base . 3 15s 10s
   ```
4. `git push -u origin HEAD` (never to master)
5. Create PR with `gh pr create --base <base> --title ... --body-file <file>`

### 4. task-gaps

**Purpose**: Review GitHub issues for ambiguities, inconsistencies, and gaps before implementation starts.

**Model**: Opus (high reasoning capability needed)

**Workflow**:
1. **Find Issue**: From argument, PR closing refs (`gh pr view --json closingIssuesReferences`), branch name pattern (`issue-80-...`)
2. **Check against code**: Read touched files (READMEs, types/, constants/, tests)
3. **Analyze for**:
   - **Ambiguities**: Technical points open to multiple implementations
   - **Inconsistencies**: Requirements that cannot both hold; named file/option that doesn't exist
   - **Gaps**: Acceptance criteria testable with load tests; failure/refusal paths; per-request cost

**Report Headings**:
- Issue (#N title, state, labels)
- Ambiguities (where, quote, readings, question to ask)
- Inconsistencies (A, B, conflict, likely resolution)
- Gaps (missing, why it matters, action)
- Summary (ready or not, 2-3 things to settle first, confidence)

### 5. verify-change

**Purpose**: Run all required checks before a change counts as done; feeds Verification/Not verified sections of PR.

**Check Order** (fix failures before proceeding):
1. `pnpm lint` - ESLint check
2. `pnpm build` - TypeScript compilation
3. `pnpm quality` - Unit tests with coverage + fallow audit
4. `pnpm test:integration` - Server types integration test

**Conditional Checks**:
- **Load test** (`pnpm load-test`): Required if request path changed; say "Not run" here if no k6/Docker (CI runs it)
- **Workflow changes**: Also run `zizmor .github`

**Failure Handling**:
- Find root cause, never add `continue-on-error` or use `--no-verify`
- Flaky tests that pass only on retry: check retry log, fix test
- Lint failures: fix with `pnpm exec eslint --fix <paths>`, read `git diff` hunks

**Report Format**:
- **Ran and passed**: Commands as run
- **Ran and failed**: Command + failure message
- **Not run**: Command + reason (e.g., no k6/Docker)
- **Task** (`verify-task`): Requirements status - Partial/Missing, or "all covered"

### 6. verify-task

**Purpose**: Gap analysis comparing current branch against GitHub issue it closes.

**Model**: Opus (deep reasoning for requirement comparison)

**Workflow**:
1. **Collect Issues**: From argument, PR refs, commit message (`git log origin/master..HEAD`), branch name pattern
2. **Fetch Details**: `gh issue view <N> --json number,title,body,state,labels,comments,url`
3. **Review Change**: `git diff $(merge-base HEAD origin/master)...HEAD`, check tests and code
4. **Judge Per Requirement**: ✅ Done / ⚠️ Partial / ❌ Missing

**Repository Rule Checks** (one line each in report):
- Test next to code (`name.test.ts`) that fails without change; no fixed sleeps; no passing-only-on-retry
- Request path changed: k6 scenario in `tools/src/k6` or stated reason; nothing extra per request in front process
- Changed option/default/header/message type updated in READMEs and doc comments
- Kebab-case files, one function per file in `utils/`/domain folders, types in `types/`, constants in `constants/`
- No `any`/casts, flat conditions, no dead comments; new workspace:* dependency in `.fallowrc.jsonc` boundaries
- No editing of package `version`/`gitHead`; no unrelated packages/** edits (publishing)
- `.github/`: actions pinned to SHA with version comment, minimal permissions, persist-credentials: false
- PR body follows template, has Closes #N link; tick only what ran

**Report Headings**:
- Issue (#N title, state, others)
- Requirements (✅/⚠️/❌ per requirement)
- Tests (✅/⚠️/❌/N/A with reason)
- Repository checks (one line each - pass/fail)
- What needs to be done (file, function, test, scenario per ⚠️/❌)
- Summary (completeness, confidence, what couldn't be checked)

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
// utils/hasher.ts  // One function per file
export const hashData = (...data) => /* ... */

// domain/tls/ (barrel index.ts)
// Re-exports all files for clean imports:
export * from './certificates';
export * from './keyPair';
```

**Import Convention**:
```typescript
// ✅ Good: Import through barrel
import { validateCert } from '../tls'  // index.ts exports everything

// ❌ Bad: Direct file import (eslint no-restricted-imports)
import { validateCert } from './certificates/validate-cert'
```

### 5. Documentation Updates

**Golden Rule**: Never change an option/default/header without updating docs in the same commit

**What to update**:
- Package `README.md`
- Root `README.md`, `tools/README.md`
- Doc comments on types and functions
- This guide (`docs/guides/agents.md`)
- PR description (if behavior changed)

### 6. PR Description Template Usage

**Common Mistake**: Listing CI checks in "Verification" section

**Correct Pattern**:
```markdown
## Verification

Tried by hand:
```bash
pnpm exec jest packages/node-webserver/src/middlewares/ --testNamePattern="compression"
# Output shows test passes with expected behavior
```

**Not verified:**
- Load test for compression changes (requires k6/Docker)
- Access logs output format change (needs manual inspection)
```

### 7. Package Dependency Management

**Before adding new workspace:* dependency**:

1. Check `FALLOW_BOUNDARIES` in `.fallowrc.jsonc` - add to boundaries if needed
2. Document the change reason in commit message
3. Verify no circular imports introduced (fallow audit)
4. Update complexity metrics if function limits changed

### 8. Workflow Security Hardening

**Always verify before workflow changes**:
- Actions pinned to SHA with version comment: `uses: owner/action@<sha> # v1.2.3`
- Permissions minimized: `permissions: contents: read` at job level
- No untrusted interpolation in `run:` lines
- `persist-credentials: false` on every checkout

**Run**: `zizmor .github` before committing workflow changes

### 9. File Naming Convention

```typescript
// ✅ Good patterns:
utils/hasher.ts            // Single function named after itself
domain/tls/index.ts        // Barrel file exports all domain modules
middlewares/compression.ts // One middleware per file
types/hostname.ts          // Type definitions
constants/timeouts.ts      // Related constants together
scripts/server-start.ts    // Scripts read args and call utils

// ❌ Bad patterns:
utils/hashing-helpers.ts   // Multiple functions in one file (unless small)
domain/tls/certificates.ts # Direct import instead of barrel
```

### 10. Test Writing Standards

**Requirements**:
- ✅ One test file per unit (`name.test.ts`)
- ✅ Tests fail without the change they cover
- ✅ Both success AND refusal path tested
- ✅ No fixed sleeps (wait for events)
- ✅ No passing only on retry (check `jest-retry.js` logs)

**Example**:
```typescript
describe('worker pool', () => {
  test('accepts request when worker available', async () => {
    // Success path: immediate acceptance
  });

  test('returns 503 when limit reached', async () => {
    // Refusal path: timeout with Retry-After header
  });
});
```

### 11. Error Handling Patterns

**Node Native APIs**:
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

### 12. Front Process Optimization Rules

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

### 13. Configuration Changes Handling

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

### Skill Triggers

| Goal | Command | Model |
|------|---------|-------|
| Fix CI failure | `check ci` | Sonnet |
| Delete merged branches | `delete merged branches` | Haiku |
| Create PR | `open pr` | Sonnet |
| Review issue before work | `task gaps #N` | Opus |
| Run checks before done | `verify change` | Sonnet |
| Check requirement completeness | `verify task` | Opus |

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

**Last Updated**: 2026-12-01  
**Maintained by**: Project maintainers via CI hooks and verification skills  
