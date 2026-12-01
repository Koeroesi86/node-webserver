# LM Studio / Bionic MCP Configuration

This folder contains configuration files for using the node-webserver project's skills with **LM Studio** and the **Bionic MCP Server**.

## Quick Start

### For LM Studio Users with Local Models

1. **Install the Bionic MCP Server** in your LM Studio instance
2. **Copy this config file** to your LM Studio's MCP server configuration:
   ```bash
   # Copy from project to LM Studio's MCP config location (typically ~/.lmstudio/)
   cp /home/krisz/Development/node-webserver/.claude/configs/bionic-mcp-config.json \
      $HOME/.lmstudio/mcp-servers/bionic-local.json
   ```

3. **Configure your model mappings** in the `modelsPerSkill` section of `bionic-mcp-config.json`:
   ```json
   "modelsPerSkill": {
     "check-ci": { "modelIdentifier": "qwen3.5-9b" },
     // ... other skills
   }
   ```

4. **Restart LM Studio** - the MCP server will now use your local models!

## Available Skills & Model Assignments

| Skill | Assigned Model | Task Type | Example Trigger |
|-------|---------------|-----------|-----------------|
| `check-ci` | Qwen3.5 9B | CI log diagnosis | "ci failed", "/check-ci" |
| `close-merged-branches` | Qwen3.5 9B | Branch parsing | "delete merged branches" |
| `verify-change` | Qwen3.5 9B | Command execution | "verify change", "/verify-change" |
| `open-pr` | Gemma4 26B | PR template + logic | "open pr", "/open-pr" |
| `task-gaps` | Gemma4 26B | Requirement analysis | "task gaps #N" |
| `verify-task` | Gemma4 26B | Gap judgment | "verify task" |

## How It Works

The Bionic MCP Server reads `.claude/skills/*.md/SKILL.md` files for:
- **Skill names and descriptions** (trigger patterns)
- **Allowed tools** (which capabilities each skill has)
- **Model requirements** (original `model:` field from Claude Code)

Then applies this config file to override model assignments with your local models.

## Model Rationale

### Qwen3.5 9B - Small Model Tasks ✅
These skills benefit from tool execution and have straightforward reasoning:

1. **check-ci**: Parses CI logs, identifies errors, suggests fixes
   - Tool use compensates for lighter reasoning model
   - Log parsing is pattern-matching, not deep reasoning

2. **close-merged-branches**: Extracts branch info from script output
   - Simple text extraction and formatting
   - No complex decision-making needed

3. **verify-change**: Runs verification commands (lint, build, test)
   - Command execution + result reporting
   - Clear pass/fail outcomes, minimal ambiguity

### Gemma4 26B - Large Model Tasks 🧠
These skills require multi-step reasoning and judgment:

1. **task-gaps**: Reviews GitHub issues for ambiguities/inconsistencies/gaps
   - Needs to analyze requirements against current codebase
   - Detects subtle logical inconsistencies
   - Multi-step analysis with unclear boundaries

2. **open-pr**: Creates PRs with package publishing logic
   - Must understand dependency trees (which packages publish when others change)
   - Accurate template filling with conditional sections
   - Deterministic output for CI compatibility

3. **verify-task**: Compares branch against issue requirements
   - Judge each requirement as ✅ Done / ⚠️ Partial / ❌ Missing
   - Read tests to verify implementation completeness
   - Complex judgment calls across multiple files

## Configuration File Structure

### `bionic-mcp-config.json`

Main configuration with:
- **Model mappings**: Which model for which skill
- **Tool settings**: Allowed commands, paths, timeouts
- **Context optimization**: Special handling for small models
- **Dynamic switching**: Automatic model upgrade for complex subtasks

Example snippet:
```json
"modelsPerSkill": {
  "task-gaps": {
    "modelIdentifier": "gemma-4-26b",
    "allowedModels": ["gemma-4-26b"], // Force large model, no fallback
    "reasoning": "Complex ambiguity detection needs large model"
  }
}
```

### `skill-models.jsonc`

Human-readable documentation of the mappings:
- Describes each model's capabilities
- Lists recommended use cases
- Includes notes on what each model is good at/bad at

## LM Studio Setup Steps

### Step 1: Configure MCP Server

In your LM Studio instance, add a new MCP server with these settings:

```json
{
  "name": "bionic-node-webserver",
  "command": "/path/to/your/bionic-mcp-server", 
  "env": {
    "PROJECT_ROOT": "/home/krisz/Development/node-webserver",
    "DEFAULT_MODEL": "qwen3.5-9b"
  },
  "configPath": ".claude/configs/bionic-mcp-config.json"
}
```

### Step 2: Verify Models Are Available

Ensure your LM Studio instance has both models loaded:
1. Open Model Settings
2. Add `qwen3.5-9b` as a model (if not already available)
3. Add `gemma-4-26b` as a model (if not already available)

### Step 3: Test Skills

Try these triggers in the chat to verify skills work:

```
# Simple skill (should use qwen3.5-9b automatically)
"/check-ci" or "ci failed for this branch?"

# Complex skill (should use gemma-4-26b automatically) 
"/task-gaps #N" where N is an issue number, or "verify task against the current branch"
```

## Troubleshooting

### Skill uses wrong model

**Problem**: Small tasks using Gemma 26B unnecessarily  
**Fix**: Check `modelsPerSkill` mapping in config; ensure skill name matches exactly from SKILL.md file

### Skill can't execute commands

**Problem**: Bash tools not allowed or project path incorrect  
**Fix**: Verify `toolSettings.shellCommandsAllowed` includes "bash", and `projectRoot` is correct

### Context window exceeded on small model

**Problem**: Qwen3.5 9B running out of context when reading large files  
**Solution enabled by default**: Check `contextOptimization.enableForSmallModels` - should summarize long outputs automatically

### PR template output malformed

**Problem**: Inconsistent JSON in PR body sections  
**Fix**: Ensure `open-pr` skill uses `gemma-4-26b` (large model), check `allowedModels` restriction is working

## Advanced Configuration

### Force a specific model for all skills

```json
"defaultModel": {
  "identifier": "qwen3.5-9b",
  "displayName": "Qwen3.5 9B - Small Model"
}
```

Remove individual `modelsPerSkill` entries to use default for everything.

### Allow model fallbacks

For skills that work with either model:

```json
"open-pr": {
  // Force specific model (no fallback)
  "allowedModels": ["gemma-4-26b"] 
}

// OR allow both models (will choose based on context complexity)
"check-ci": {
  // Any allowed model can run this skill
  "allowedModels": ["qwen3.5-9b", "gemma-4-26b"]
}
```

### Enable dynamic switching

For skills that might need larger models under certain conditions:

```json
"dynamicSwitching": {
  "enabled": true,
  "rules": [
    {
      "skill": "check-ci",
      "condition": "load test failure (k6/Docker missing)",
      "switchToModel": "gemma-4-26b",
      "reason": "Runner noise requires better reasoning"
    }
  ]
}
```

## Compatibility Notes

### With Claude Code
This configuration is **project-specific**. When using Claude Code (not LM Studio), it ignores `.claude/configs/` and uses the `model:` field from each SKILL.md file. To use local models with Claude Code, you'd need a different setup (e.g., Ollama MCP server).

### With Bionic in LM Studio
The configs here are **specific to this project**. Copy the relevant files to your target project's `.claude/configs/` folder if you want to port these skills elsewhere.

## Files Explained

| File | Purpose | Who Uses It |
|------|---------|-------------|
| `bionic-mcp-config.json` | Active MCP server configuration (model mappings, tool settings) | LM Studio + Bionic MCP |
| `skill-models.jsonc` | Documentation of skill-to-model rationale and capabilities | Humans reading configs |
| `README.md` | This file - usage instructions | Anyone configuring in LM Studio |

---

**Last Updated**: 2026-12-01  
**Compatible with**: Bionic MCP Server v3.31.0+ (check `.claude/hooks/fallow-gate.sh`)  
**Tested on**: LM Studio 2.x with Qwen3.5 9B and Gemma4 26B models
