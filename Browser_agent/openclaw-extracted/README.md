# OpenClaw Extracted — Stonic Integration Reference

Yeh folder OpenClaw open-source agent ka extracted core hai.
**OpenClaw folder ab delete ho sakta hai** — yeh extraction complete aur organized hai.

---

## Folder Map

### 01-browser-engine/ (73 files)
**Kya hai:** OpenClaw ka complete browser automation engine
- `cdp.ts`, `cdp.helpers.ts`, `cdp-timeouts.ts` — Chrome DevTools Protocol (CDP) raw connection
- `cdp-proxy-bypass.ts` — Proxy bypass logic for CDP
- `chrome.ts`, `chrome.executables.ts`, `chrome.profile-decoration.ts` — Chrome process management
- `chrome-mcp.ts`, `chrome-mcp.snapshot.ts` — Chrome MCP integration (user's real Chrome)
- `client.ts`, `client-actions.ts`, `client-actions-*.ts` — Browser client actions (click, type, scroll)
- `client-fetch.ts` — Authenticated fetch via browser loopback
- `bridge-server.ts`, `bridge-auth-registry.ts` — Local HTTP server bridging agent ↔ browser
- `pw-role-snapshot.ts` — **[MOST IMPORTANT]** ARIA role-based element snapshots (stable refs, not coords)
- `pw-ai.ts`, `pw-ai-module.ts`, `pw-ai-state.ts` — AI-optimized Playwright wrappers
- `screenshot.ts` — Screenshot capture
- `profiles.ts`, `profiles-service.ts`, `profile-capabilities.ts` — Multi-profile support
- `server.ts`, `server-context.ts`, `server-context.*.ts` — Browser server context management
- `server-lifecycle.ts`, `server-middleware.ts` — Server lifecycle
- `session-tab-registry.ts` — Tab tracking
- `snapshot-roles.ts` — Role definitions for snapshots
- `navigation-guard.ts`, `url-pattern.ts` — Navigation safety
- `form-fields.ts` — Form interaction helpers
- `control-auth.ts`, `control-service.ts` — Browser control authentication
- `config.ts`, `constants.ts`, `errors.ts`, `paths.ts`, `http-auth.ts`, `csrf.ts`

**Stonic mein use:** `electron/services/browser-manager.js` ko ARIA-based snapshot se enhance karo

---

### 02-agent-core/ (223 files + subfolders)
**Kya hai:** OpenClaw ka main agent brain — ReAct loop, tool execution, LLM integration

#### Root files (key ones):
- `bash-tools.ts` — Main bash tool definition (entry point)
- `bash-tools.exec.ts` — **[CORE]** Shell command execution engine
- `bash-tools.exec-types.ts` — Exec type definitions
- `bash-tools.exec-host-node.ts` — Node.js execution host
- `bash-tools.exec-host-shared.ts` — Shared exec logic
- `bash-tools.exec-runtime.ts` — Runtime execution handler
- `bash-tools.exec-approval-request.ts` — User approval UI request
- `bash-tools.exec-approval-followup.ts` — Approval follow-up handling
- `bash-tools.process.ts` — Process management tool
- `bash-tools.shared.ts` — Shared bash tool utilities
- `bash-process-registry.ts` — Background process tracking
- `pi-embedded.ts` — Embedded Pi agent entry
- `pi-embedded-runner.ts` — **[CORE]** Main agent runner orchestrator
- `pi-embedded-subscribe.ts` — **[CORE]** Event stream subscription (text + tool streaming)
- `pi-embedded-subscribe.handlers.ts` — Event handlers
- `pi-embedded-subscribe.handlers.tools.ts` — Tool event handlers
- `pi-embedded-subscribe.handlers.lifecycle.ts` — Lifecycle handlers
- `pi-embedded-subscribe.handlers.messages.ts` — Message handlers
- `pi-embedded-subscribe.tools.ts` — Tool stream processing
- `pi-embedded-subscribe.types.ts` — Type definitions
- `pi-embedded-subscribe.raw-stream.ts` — Raw stream access
- `pi-embedded-helpers.ts` — Helper utilities
- `pi-embedded-payloads.ts` — Payload construction
- `pi-embedded-messaging.ts` — Messaging utilities
- `pi-embedded-utils.ts` — General utilities
- `pi-embedded-block-chunker.ts` — Block chunking for streaming
- `pi-tools.ts` — **[CORE]** Tool registration and management
- `pi-tools.types.ts` — Tool type definitions
- `pi-tools.schema.ts` — Tool schema definitions
- `pi-tools.params.ts` — Parameter handling
- `pi-tools.read.ts` — Read tool implementation
- `pi-tools.policy.ts` — Tool policy enforcement
- `pi-tools.before-tool-call.ts` — Pre-execution hooks
- `pi-tools.host-edit.ts` — Host file editing tool
- `pi-tool-definition-adapter.ts` — Tool definition adaptation
- `apply-patch.ts` — Code patch tool
- `compaction.ts` — Context compaction (history pruning when context full)
- `context.ts` — **[CORE]** Agent context building
- `context-window-guard.ts` — Context window overflow protection
- `content-blocks.ts` — Content block processing
- `system-prompt.ts`, `system-prompt-params.ts` — System prompt building
- `failover-error.ts` — Error detection for fallback
- `model-fallback.ts`, `model-fallback.types.ts` — Model fallback logic
- `tool-catalog.ts` — Tool catalog/registry
- `tool-policy.ts`, `tool-policy-pipeline.ts`, `tool-policy-match.ts` — Tool access policies
- `tool-mutation.ts` — Tool mutation tracking
- `tool-summaries.ts` — Tool result summarization
- `tool-loop-detection.ts` — Infinite loop detection
- `tool-display.ts` — Tool UI display
- `memory-search.ts` — Memory search tool
- `openclaw-tools.ts` — Full tool set registration
- `sandbox.ts` — Sandbox integration
- `subagent-registry.ts`, `subagent-control.ts`, `subagent-depth.ts` — Sub-agent management
- `subagent-spawn.ts`, `subagent-lifecycle-events.ts` — Sub-agent lifecycle
- `compaction.ts` — Context compaction

#### pi-embedded-runner/ subfolder (48 files):
- `run.ts` — **[MOST IMPORTANT]** Main ReAct loop entry point
- `run/attempt.ts` — Full agent attempt with session, tools, system prompt, loop
- Other attempt helper files

#### pi-embedded-helpers/ subfolder (10 files):
- Bootstrap and context helper functions

**Stonic mein use:** `useTextAgent.ts` ko proper ReAct loop se replace karo

---

### 03-tools/ (58 files)
**Kya hai:** Saray tool definitions — agent inhe call kar sakta hai

- `browser-tool.ts`, `browser-tool.schema.ts`, `browser-tool.actions.ts` — Full browser tool
- `web-fetch.ts`, `web-fetch-utils.ts`, `web-guarded-fetch.ts` — Web fetching
- `web-search.ts`, `web-search-core.ts`, `web-tools.ts` — Web search
- `memory-tool.ts` — Memory storage/retrieval
- `pdf-tool.ts`, `pdf-tool.helpers.ts`, `pdf-native-providers.ts` — PDF handling
- `image-tool.ts`, `image-tool.helpers.ts` — Image processing
- `sessions-spawn-tool.ts`, `sessions-send-tool.ts` — Sub-agent spawning
- `cron-tool.ts` — Scheduled tasks
- `gateway-tool.ts` — Gateway control
- `message-tool.ts` — Message sending
- `discord-actions*.ts` — Discord integration
- `slack-actions.ts` — Slack integration
- `telegram-actions.ts` — Telegram integration
- `whatsapp-actions.ts`, `whatsapp-target-auth.ts` — WhatsApp integration
- `tts-tool.ts` — Text-to-speech
- `canvas-tool.ts` — Canvas tool
- `nodes-tool.ts` — Node management
- `agent-step.ts`, `agents-list-tool.ts`, `subagents-tool.ts` — Agent tools
- `common.ts`, `tool-runtime.helpers.ts`, `media-tool-shared.ts` — Shared utilities

**Stonic mein use:** Tools directly import/adapt karo jahan needed ho

---

### 04-skills-system/
**Kya hai:** Skills loading infrastructure + 53 ready-made skill definitions

#### skills-infra/ (13 files):
- `types.ts` — Skill type definitions (Skill, SkillEntry, OpenClawSkillMetadata)
- `frontmatter.ts` — **[KEY]** YAML frontmatter parser with install specs
- `workspace.ts` — Skill loading from directories
- `config.ts` — Skills configuration
- `bundled-dir.ts`, `bundled-context.ts` — Bundled skills directory
- `tools-dir.ts` — Tools directory
- `filter.ts` — Skill filtering
- `serialize.ts` — Skill serialization
- `plugin-skills.ts` — Plugin-based skills
- `refresh.ts` — Skill refresh logic
- `env-overrides.ts` — Environment-based overrides

#### skill-definitions/ (53 skills):
`1password`, `apple-notes`, `apple-reminders`, `bear-notes`, `blogwatcher`,
`blucli`, `bluebubbles`, `camsnap`, `canvas`, `clawhub`, `coding-agent`,
`discord`, `eightctl`, `gemini`, `gh-issues`, `gifgrep`, `github`, `gog`,
`goplaces`, `healthcheck`, `himalaya`, `imsg`, `mcporter`, `model-usage`,
`nano-banana-pro`, `nano-pdf`, `node-connect`, `notion`, `obsidian`,
`openai-image-gen`, `openai-whisper`, `openai-whisper-api`, `openhue`,
`oracle`, `ordercli`, `peekaboo`, `sag`, `session-logs`, `sherpa-onnx-tts`,
`skill-creator`, `slack`, `songsee`, `sonoscli`, `spotify-player`, `summarize`,
`things-mac`, `tmux`, `trello`, `video-frames`, `voice-call`, `wacli`,
`weather`, `xurl`

**Stonic mein use:** Existing skills system ko enhance karo frontmatter parser se

---

### 05-security/ (26 files)
**Kya hai:** Security policies, dangerous tools list, audit system

- `dangerous-tools.ts` — **[KEY]** List of tools requiring approval before execution
- `external-content.ts` — **[KEY]** Wrap browser content to prevent prompt injection
- `audit.ts`, `audit-fs.ts`, `audit-tool-policy.ts` — Audit logging
- `audit-channel*.ts` — Channel-specific audit
- `audit-extra*.ts` — Extra audit logging
- `audit.runtime.ts`, `audit.deep.runtime.ts` — Runtime audit
- `config-regex.ts` — Config validation regex
- `dangerous-config-flags.ts` — Dangerous config detection
- `dm-policy-shared.ts` — DM policy
- `fix.ts` — Security fix utilities
- `mutable-allowlist-detectors.ts` — Allowlist detectors
- `safe-regex.ts` — Safe regex validation
- `scan-paths.ts` — Path scanning
- `secret-equal.ts` — Secret comparison (timing-safe)
- `skill-scanner.ts` — Skill security scanning
- `windows-acl.ts` — Windows ACL management
- `channel-metadata.ts` — Channel metadata
- `host-env-security-policy.json` — Host env security policy

**Stonic mein use:** `dangerous-tools.ts` aur `external-content.ts` immediately add karo

---

### 06-infra/ (31 files)
**Kya hai:** Execution infrastructure — approvals, path safety, retry logic

- `exec-approvals.ts` — **[KEY]** Main exec approval system
- `exec-approvals-allowlist.ts` — Command allowlist
- `exec-approvals-analysis.ts` — Command analysis for approval
- `exec-approval-command-display.ts` — Display approval request to user
- `exec-approval-reply.ts` — Handle approval reply
- `exec-approval-surface.ts` — Approval UI surface
- `exec-approval-forwarder.ts` — Forward approvals to channels
- `exec-approval-session-target.ts` — Session-based approval targeting
- `exec-safe-bin-policy.ts` — Safe binary policy
- `exec-safe-bin-trust.ts` — Binary trust validation
- `exec-safe-bin-policy-validator.ts` — Policy validator
- `exec-safe-bin-runtime-policy.ts` — Runtime policy
- `exec-safe-bin-policy-profiles.ts` — Policy profiles
- `exec-safety.ts` — **[KEY]** Command safety validation
- `exec-obfuscation-detect.ts` — **[KEY]** Detect obfuscated/evasive commands
- `exec-allowlist-pattern.ts` — Allowlist pattern matching
- `exec-command-resolution.ts` — Command path resolution
- `exec-wrapper-resolution.ts` — Wrapper command resolution
- `exec-host.ts` — Execution host abstraction
- `path-guards.ts` — Path boundary enforcement
- `path-safety.ts` — Path safety validation
- `path-alias-guards.ts` — Path alias detection
- `path-env.ts` — PATH environment management
- `path-prepend.ts` — PATH prepend utilities
- `retry.ts` — Retry logic
- `retry-policy.ts` — Retry policy
- `backoff.ts` — Exponential backoff
- `abort-signal.ts` — AbortSignal utilities
- `fs-safe.ts` — Safe file system operations
- `fs-pinned-write-helper.ts` — Pinned write helper

**Stonic mein use:** `exec-approvals.ts` + `exec-safety.ts` + `exec-obfuscation-detect.ts` add karo `os_exec` tool mein

---

### 07-process/ (16 files)
**Kya hai:** Process management — child processes, PTY, kill tree, Windows compat

- `exec.ts` — **[KEY]** Main process execution (child_process wrapper)
- `kill-tree.ts` — Kill process tree (parent + children)
- `spawn-utils.ts` — Process spawn utilities
- `windows-command.ts` — Windows command compatibility shim
- `command-queue.ts` — Command queuing
- `child-process-bridge.ts` — Child process bridge
- `pty.ts` — Pseudo-terminal (interactive commands)
- `lanes.ts` — Execution lanes
- `restart-recovery.ts` — Process restart recovery
- `supervisor.ts` — Process supervisor
- `registry.ts` — Process registry
- `types.ts` — Type definitions
- `env.ts` — Environment utilities
- `index.ts` — Module entry
- `child.ts` — Child process utilities
- `test-timeouts.ts` — Test timeout utilities (can ignore)

**Stonic mein use:** `exec.ts` + `kill-tree.ts` + `windows-command.ts` runtime-executor mein

---

### 08-sandbox/ (38 files)
**Kya hai:** Docker sandbox infrastructure — isolated execution environment

- `fs-bridge.ts` — **[KEY]** File system bridge (container-aware read/write)
- `fs-bridge-path-safety.ts` — Path safety for sandbox
- `fs-bridge-mutation-helper.ts` — File mutation helpers
- `fs-bridge-shell-command-plans.ts` — Shell command plans for mutations
- `fs-bridge-mutation-python-source.ts` — Python source for mutations
- `fs-paths.ts` — File path handling
- `docker.ts` — Docker integration
- `docker-backend.ts` — Docker backend
- `backend.ts` — Backend abstraction
- `ssh-backend.ts`, `ssh.ts` — SSH-based backend
- `browser.ts`, `browser-bridges.ts` — Browser sandboxing
- `config.ts`, `config-hash.ts` — Sandbox config
- `workspace.ts`, `workspace-mounts.ts` — Workspace management
- `context.ts` — Sandbox context
- `types.ts`, `types.docker.ts` — Type definitions
- `manage.ts` — Sandbox management
- `registry.ts` — Sandbox registry
- `shared.ts` — Shared utilities
- `tool-policy.ts` — Tool policy for sandbox
- `validate-sandbox-security.ts` — Security validation
- `network-mode.ts` — Network mode
- `runtime-status.ts` — Runtime status
- `hash.ts`, `path-utils.ts`, `host-paths.ts` — Utility files

**Note:** Yeh Docker ke liye hai. Personal desktop app ke liye directly use nahi hoga, lekin `fs-bridge.ts` pattern reusable hai.

---

### 09-packages-core/ (54 files)
**Kya hai:** Core type definitions, provider abstractions, shared types

- Provider types, auth types, avatar policy, chat content types
- Config types, entry metadata, status types
- Extension API types
- GitHub Copilot models and auth
- Global singleton pattern

**Stonic mein use:** Reference ke liye — types aur patterns samajhne ke liye

---

## Priority Integration Order

```
HIGH PRIORITY (Start Here):
1. 05-security/external-content.ts    → Browser content ko wrap karo
2. 05-security/dangerous-tools.ts     → Dangerous tools list banao
3. 01-browser-engine/pw-role-snapshot.ts → ARIA snapshots in browser-manager
4. 06-infra/exec-safety.ts            → os_exec mein safety check
5. 06-infra/exec-obfuscation-detect.ts → Command obfuscation detection
6. 06-infra/exec-approvals.ts         → Dangerous commands ka approval gate

MEDIUM PRIORITY:
7. 02-agent-core/pi-embedded-runner.ts  → ReAct loop pattern for text agent
8. 02-agent-core/compaction.ts          → Context management
9. 02-agent-core/tool-loop-detection.ts → Infinite loop prevention

REFERENCE (When Needed):
10. 03-tools/                          → Tool patterns to follow
11. 04-skills-system/                  → Enhanced skills with install specs
12. 07-process/windows-command.ts      → Windows exec compat
```

---

## OpenClaw Ka Dil (Heart) — Samajhne Ki Baat

OpenClaw ka actual ReAct loop `pi-agent-core` (external npm library) mein hai jo
Claude Anthropic API use karta hai. Isliye poora loop directly port nahi hoga.

**Jo hum le rahe hain:**
- PATTERNS: Kaise tools register hote hain, kaise results stream hote hain
- TOOLS: Tested, production-grade tool implementations
- SECURITY: Approval system, obfuscation detection, content wrapping
- BROWSER: ARIA-based snapshots (coordinates se better)

**Stonic ka Gemini integration intact rahega** — hum usse replace nahi kar rahe,
sirf uske upar better tools aur security add kar rahe hain.
