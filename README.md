# Sloppi

![Sloppi](https://raw.githubusercontent.com/spence-s/sloppi/main/media/logo.svg)

A shareable [Pi](https://pi.dev) package that sandboxes filesystem tools, adds a read-only ask mode, and customizes the terminal header and footer.

## Install

Review the source before installing: Pi packages execute with your user permissions.

Install from npm:

```bash
pi install npm:sloppi
```

Or install the latest development version directly from GitHub:

```bash
pi install git:github.com/spence-s/sloppi
```

To try either source for one session without changing Pi settings:

```bash
pi -e npm:sloppi
pi -e git:github.com/spence-s/sloppi
```

Manage the installation with:

```bash
pi update npm:sloppi
pi remove npm:sloppi
pi config # enable or disable individual Sloppi extensions
```

Sloppi does not change Pi's project trust behavior.

## Requirements

- Node.js 22 or newer
- Google Chrome for optional Playwright CLI browser automation
- macOS: `brew install ripgrep`
- Linux: install `bubblewrap`, `socat`, `ripgrep`, and `fd`

Sandbox currently supports macOS and Linux. Its shell UI uses Nerd Font icons but remains usable without them.

For web research in ask mode, install [`pi-web-access`](https://github.com/nicobailon/pi-web-access) separately:

```bash
pi install npm:pi-web-access
```

## Extensions

- `ask-mode.ts` — `/ask on|off|toggle|status` controls modes; `/ask <prompt>` toggles modes before submitting the prompt; `/implement` switches to agent mode and starts implementation.
- `capture-request.ts` — `/capture-request` saves the next provider payload and a private, offline HTML context-cost report.
- `commit.ts` — `/commit` stages all changes and loads an editable, model-generated Conventional Commit command into Pi's input; `/commit model` selects its model.
- `permissions/` — applies literal allow, ask, deny, or stage rules to shell commands; `/permissions` manages project rules.
- [`@sloppikit/sandbox`](packages/sandbox/) — runs Pi's filesystem tools inside Anthropic Sandbox Runtime; `/sandbox on|off|toggle|status` controls it for the current session, while `/sandbox` manages its access. Its `research_scout` tool runs isolated scout, planner, reviewer, or user-defined profiles with only read, grep, find, and list access. Configure delegation under `/sandbox` → `Advanced`.
- `startup-banner.ts` — replaces Pi's TUI header.
- `usage.ts` — `/usage` shows remaining OpenAI five-hour and weekly subscription usage plus GitHub Copilot quotas.
- `shell-ui.ts` — adds a Powerlevel10k-inspired prompt and status area to Pi's terminal UI. Up and Down browse matching native Zsh history while the editor contains a `!`, `!!`, or `!!!` host command; text after the marker is used as a literal prefix query.
- `zshrc.ts` — loads `~/.zshrc` before evaluating host-side shell commands, preserving Zsh aliases and functions without enabling interactive prompt plugins. It uses `$SHELL` when that shell is Zsh. Commands are recorded in configured Zsh history. See [Zsh host commands](#zsh-host-commands).

Sandbox overrides Pi's built-in `bash`, `edit`, `find`, `grep`, `ls`, `read`, and `write` tools. It also uses those sandboxed operations for `research_scout` filesystem access. This is the complete Sloppi sandbox boundary: tools supplied by other Pi extensions run with their normal host permissions unless those extensions provide their own isolation. Installing or enabling another extension does not automatically put its tools inside Sloppi's sandbox. Turning the sandbox off routes Sloppi's managed tools directly through the host with your user permissions.

### Zsh host commands

When `$SHELL` is Zsh, use these prefixes in Pi's TUI to run commands on the host. **Output saved in the conversation is not necessarily sent to the model.**

| Example | Terminal input | Output saved in conversation | Output sent to model |
| --- | --- | --- | --- |
| `! git status` | No | Yes | Yes |
| `!! git status` | No | Yes | No |
| `!i git add -p` | Yes | Yes | Yes |
| `!!i git add -p` | Yes | Yes | No |
| `!!! vim .` | Yes | No | No |

Use a space after `i`: `!i echo hey` runs `echo hey`, but `!iecho hey` tries to run `iecho hey`.

- **For prompts**, use `!i` or `!!i`. Pi displays stdout and stderr as the command runs and saves both for scrollback. Choose `!!i` to review the output yourself without sharing it with the model. Pi doesn't capture keystrokes directly, but it does record anything the program echoes.
- **For full-screen apps** like Vim or htop, use `!!!`. Unlike `!!i`, it connects stdout and stderr directly to the terminal instead of piping them through Pi. The app sees a real TTY, and its screen redraws stay out of the conversation.

Direct `sudo` commands get terminal input automatically. Direct `sudoedit`, `sudo -e`, and `sudo --edit` commands get full terminal control without output capture.

### Request context report

Run `/capture-request`, then send a prompt. Open the notified `request-capture-*/context-report.html` path in your browser. The owner-only directory also contains `latest-request.json` and `last-instructions.txt`; captures no longer overwrite files in the project root.

The report separates instructions, tool declarations, conversation, and request settings. It includes byte sizes, expandable instruction sections and schemas, context-window estimates, and uncached/cache-rate cost scenarios using Pi's configured model prices. Token counts are rough character-based estimates, not provider billing measurements. Capture a fresh session to compare your default overhead with an ongoing conversation.

Reports make no network or model calls. They contain sensitive context: do not commit or share them, and delete capture directories when finished. Other projects should ignore `request-capture-*/` too.

### Command permissions

Use `/permissions` for the current project or `/permissions global` for global rules. The settings menu manages literal command selectors with four actions: `allow`, `ask`, `deny`, and `stage`. Rules live in `~/.pi/permissions.json`:

`command` is an ordered literal argv prefix: `acli confluence` matches Confluence operations but not `acli jira`. Each `passthrough` entry is a literal argv sequence that skips that rule when found after its prefix and before `--`. The longest matching selector controls each invocation; across a pipeline, chain, substitution, or compound statement, action precedence is `deny`, `stage`, `ask`, then `allow`. Unmatched commands are allowed.

With the Sloppi sandbox enabled, the key distinction is where an approved command runs: **`ask` runs it inside the sandbox, while `stage` hands it to you to run on the host system with your user permissions.** `ask` offers one-time or session approval. `deny` blocks the complete Bash expression. `stage` blocks the model call and copies the unchanged expression to the editor with one leading `!`; review or edit it, then press Enter to run it on the host. `!` includes output in model context; change it to `!!` to keep output out of context. Request staged commands one at a time.

Dynamic executables, variables, wrappers such as `env`, shell `-c` strings, and malformed or multiline input intentionally do not match.

### Browser automation

The first sandboxed `playwright-cli` command starts a disposable headless Chrome on the host for the current session. Chrome traffic uses SRT's authenticated filtering proxy.

```bash
npm run dev
playwright-cli open http://localhost:3000
playwright-cli snapshot
/playwright off
```

Playwright is off by default. Use `/playwright on|off|status` for explicit control. Enable local connections under `/sandbox` → `Network Access` before using a local development server. Playwright CLI blocks direct `file:` navigation by default; serve local files from inside the sandbox instead. The browser control endpoint is visible inside the sandbox while enabled, so this bridge is not equivalent to running Chrome itself under SRT.

### Rendered web fallback

`rendered_fetch` renders one JavaScript-driven public page when the normal `fetch_content` call reports that client-side rendering is required. For example, after that failure Pi can call `rendered_fetch` with the same URL. The packaged `rendered-fetch` skill preserves `fetch_content` as the default and guides this fallback behavior.

Each call launches disposable headless Chrome directly on the host, extracts visible text and links, and closes the browser. It uses direct host networking—not SRT or a proxy—and does not use a personal profile, cookies, API key, crawler, or hosted rendering service. This is not an authentication, anti-bot, or browser security solution: rendered pages retain ordinary browser risk, can contact other hosts, and return untrusted content that may contain prompt injection.

### Research agent profiles

Research agents are off by default. Enable them persistently with `/sandbox global` → `Advanced` → `Research agents`. While one runs, its activity panel shows the current phase, elapsed time, read/search counters, usage, and cancel hint; `Ctrl+O` expands the detailed transcript. The `research_scout` tool includes `scout`, `planner`, and `reviewer` profiles. Add user profiles under `~/.pi/agent/agents/*.md`:

```md
---
name: architecture-reviewer
description: Review repository architecture and boundaries
tools: read, grep, find, ls
model: anthropic/claude-sonnet-4-6
---

Review the requested architecture using repository evidence. Cite relevant files.
```

The `model` and `tools` fields are optional. Profiles without a model use the Research Scout model selected under `/sandbox` → `Advanced`; a local model overrides the global model. Tool choices are always restricted to `read`, `grep`, `find`, and `ls`; listing another tool does not grant it. User profiles with a built-in name override that profile. Existing calls without an `agent` continue to use `scout`.

## Sandbox configuration

Sandbox writes `sandbox.json` beside Pi's agent directory. This is `~/.pi/sandbox.json` by default and follows `PI_CODING_AGENT_DIR` when that environment variable is set.

Global SRT options live at the root. Project overrides live under `projects["/absolute/project/path"]`; arrays are combined and project scalar values override global values.

```json
{
  "network": {
    "allowedDomains": ["registry.npmjs.org:443"]
  },
  "sandbox": {
    "exposeEnv": ["SAFE_GLOBAL_VAR"]
  },
  "projects": {
    "/absolute/project/path": {
      "filesystem": {
        "allowRead": ["/shared/read-only"],
        "allowWrite": ["/shared/writable"]
      },
      "sandbox": {
        "exposeEnv": ["SAFE_PROJECT_VAR"]
      }
    }
  }
}
```

`exposeEnv` contains host environment variable names, not values. Manage it under `/sandbox` → `Advanced` → `Environment Variables`. Global and project lists combine; missing variables are ignored. Use the separate `Share host home directory` option to expose `HOME`; otherwise the sandbox supplies a private scratch home. Filesystem rules still control access to the host home directory. Sloppi's fixed `PATH`, `LANG`, `TMPDIR`, and `USER` values cannot be overridden.

Request policies add method, path, and exact header-value restrictions to an allowed destination:

```json
{
  "network": {
    "allowedDomains": ["api.example.com:443"]
  },
  "sandbox": {
    "requestPolicies": [
      {
        "destination": "api.example.com:443",
        "allow": [
          {
            "methods": ["POST"],
            "pathPrefixes": ["/v1/jobs"],
            "headers": { "x-environment": ["preview"] }
          }
        ]
      }
    ]
  }
}
```

Global and project request policies combine. A listed destination denies requests unless one `allow` rule matches; predicates within a rule all apply. `paths` matches exactly, while `pathPrefixes` matches a path segment and its children. Destinations require an exact `host:port` and must also be present in `network.allowedDomains`. Sloppi enables SRT TLS termination when policies are configured, so protected HTTPS destinations cannot be listed in `tlsTerminate.excludeDomains`. Do not store secret header values in this file. Run `/reload` after editing the file.

Use `/sandbox on|off|toggle|status` to control sandboxing for the current Pi session; each new session starts with it on. Use `/sandbox` to manage the current project's access interactively, or `/sandbox global` for global access. Access views and rule lists show the effective configuration, while changes apply only to the selected project or global layer.

By default, filesystem tools can write only the current project and private session scratch space. Global Pi skills and Git/npm package directories are readable. Network access is denied until allowed. A blocked network request can prompt to add a project domain rule.

Sandbox is an additional experimental boundary for the Sloppi-managed tools listed above, not a guarantee or a process-wide boundary around Pi. Review other extensions before installing them: extension code and its tools execute in Pi's host process by default. Broad filesystem paths, domains, Unix sockets, Apple Events, or weaker SRT isolation options reduce SRT's protection. See [Anthropic Sandbox Runtime](https://github.com/anthropic-experimental/sandbox-runtime) for platform limitations.

## Development

```bash
npm install
npm run check
npm run lint
npm test
```

Tests use Node's native test runner. Runtime state and machine-specific Pi settings are gitignored.

## Workspace development

This repository uses npm workspaces under `packages/*`. The root package is
still the Sloppi bundle; `packages/sandbox` is the standalone sandbox package.
The sandbox source is loaded directly by Pi, without a build step. Sloppi bundles
that dependency and lists its extension in the root Pi manifest.

```bash
npm install
npm run check
npm run lint
npm test
npm run build

# Run only the sandbox tests
npm test --workspace @sloppikit/sandbox

# Load only the sandbox in Pi
pi -e ./packages/sandbox
```

The root uses `file:packages/sandbox`, so local installs do not fetch the sandbox
from npm. Sloppi bundles it when published. To release the sandbox separately,
edit its `version`, run `npm install` to update the lockfile, and publish it with:

```bash
npm publish --workspace @sloppikit/sandbox --access public
```

Release the root Sloppi package separately with the existing release workflow.
