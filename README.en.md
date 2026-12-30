# OpenCode Project Groups

[![CI](https://github.com/Zhenhui11/opencode-project-groups/actions/workflows/ci.yml/badge.svg)](https://github.com/Zhenhui11/opencode-project-groups/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![OpenCode Desktop](https://img.shields.io/badge/OpenCode%20Desktop-2.7.x-111111)](https://opencode.ai)

[简体中文](README.md) | **English**

> A GUI plugin for **OpenCode Desktop 2.7.x** that turns Home into a **three-pane project browser**: groups on the left, all projects of the selected group in the middle, and all sessions of the selected project on the right — with sorting for groups, projects, and sessions, right-click pinning, plus project and conversation search.

> Contains only plugin source code, icons, docs, and tests. No OpenCode config, API keys, tokens, account data, or local data are included.

![Home three-pane project browser](docs/screenshot-home.png)

## Features

- **Three-pane project browser on Home** (top-tabs layout)
  - **Left pane · Groups**: lists **All** (selected by default), **Ungrouped**, and every custom group vertically, with project counts and color dots.
  - **Middle pane · All Projects**: shows all projects in the selected group; the header shows “All Projects” and the count, with the current scope (All / Ungrouped / group name) underneath.
  - **Right pane · All Conversations**: selecting a project in the middle lists all of its sessions on the right; when no project is selected, it shows “Select a project to see all conversations”.
  - Click a session to open it. Use `+` on a project row or “New Session” in the right pane to start a new session in that project.
  - **Search projects and conversations**: click the top search box to open the “Search Projects & Conversations” dialog. Type a keyword to search project names/paths and conversation titles/project names at once; results are split into Projects and Conversations — click a project to jump to all of its conversations, or click a conversation to open it directly. “Automations / Settings / Help” stay at the bottom of the left pane.
- **Sorting**
  - **Groups**: Manual / Name / Project count. In manual mode, the selected group row shows up/down buttons.
  - **Projects**: Manual (within a group) / Recently active / Name / Session count. In manual mode, the selected project row shows up/down buttons.
  - **Sessions**: Recently updated / Oldest / Title.
  - Sort modes and manual order are saved automatically.
- **Right-click pinning**
  - Right-click a group, project, or session and choose “Pin Group / Pin Project / Pin Session”; when already pinned, the menu shows “Unpin” with a check mark.
  - Pinned groups move to the top of the groups list; pinned projects move to the top of their group (and are also prioritized in the All / Ungrouped views); pinned sessions move to the top of the project’s session list. Pinned items take precedence over the current sort mode, and unpinning returns them to their original sorted position.
  - Pinned rows show a pin icon, and pinned state is saved automatically across restarts. Pinning works in the Home three-pane view, the search dialog, and the sidebar view.
- **Group management**
  - Create, rename, delete, move groups up/down, and pick a group color.
  - Assign projects from “All Projects” with a per-row dropdown, or search and add projects inside a group; projects in another group can be moved with one click.
  - Search by project name or path. A project belongs to only one group; deleting a group never deletes projects.
- **Sidebar integration** (sidebar layout)
  - The same grouped project section appears in the sidebar, and both the whole section and individual groups can be collapsed.
- **Local auto-save**
  - Groups, sort modes, collapsed state, and expanded projects are stored in OpenCode plugin storage (`Store.Value("doc")`; `plugin.toml` declares `[[stores]] name = "doc"`) and survive restarts.
- **Always-available entry points**
  - The sliders button at the end of the titlebar, the sliders button beside “Projects” on Home, the top search bar on Home, and the “Manage Project Groups” / “Search Projects & Conversations” commands in the command palette.

![Group manager dialog](docs/screenshot-manager.png)

![Search projects and conversations](docs/screenshot-search.png)

![Right-click to pin a group, project, or session](docs/screenshot-pin.png)

## Installation

### Option 1: Clone into the global plugins directory (recommended)

```bash
# macOS / Linux
git clone https://github.com/Zhenhui11/opencode-project-groups.git \
  ~/.config/opencode/plugins/project-groups
```

```powershell
# Windows PowerShell
git clone https://github.com/Zhenhui11/opencode-project-groups.git `
  "$env:USERPROFILE\.config\opencode\plugins\project-groups"
```

Restart or refresh OpenCode Desktop, open **Settings → Extensions → Plugins**, find “Project Groups”, and click **Enable**. Use **Reload** on the same page to reload it later.

> Cloning this repository is all you need. Do not place `opencode.json`, `config.local.yaml`, `.env`, `signing.key`, or any other config or secret files in the plugin directory.

### Option 2: Copy manually

Copy the following into `~/.config/opencode/plugins/project-groups/`:

```text
plugin.toml
init.js
logic.js
icons/
```

## Usage

1. Open the **Home** page in OpenCode Desktop to see the three-pane layout:
   - Choose a group in the left pane (defaults to **All**; click **Ungrouped** to check for projects that are not assigned yet).
   - The middle pane shows **All Projects** in that group; switch sorting (Recently active / Name / Session count; groups also support manual sorting).
   - Click a project in the middle pane to list **All Conversations** on the right; switch session sorting and click a session to open it.
2. Click the top “Search projects or conversations…” bar and type a keyword:
   - The left column lists matching projects (name or path); click one to return to Home with that project selected and its conversations on the right.
   - The right column lists matching conversations (title or project name); click one to open that session directly.
   - Clear the search or close the dialog to return to the three-pane layout.
3. Click the sliders icon beside the “Projects” heading (or the sliders button at the end of the titlebar) to open **Project Groups Manager**:
   - Create and name a group.
   - Search in “Add Project” on the right and click “Add”.
   - Or choose a group from the dropdown on each row under “All Projects”.
4. Manual sorting: set group sorting to “Manual” and use the up/down arrows on the selected group row; set project sorting to “Manual” and use the up/down arrows on the selected project row. Manual movement swaps within the same pinned/unpinned partition and never crosses it.
5. Pinning: right-click a group, project, or session and choose “Pin Group / Pin Project / Pin Session” to move it to the top of its list; right-click again and choose “Unpin” to restore it. Pinned items show a pin icon.

## Compatibility

- Target: **OpenCode Desktop 2.7.x** (the GUI plugin API is experimental; contract `1.22`).
- Uses the GUI plugin slots `window.overlay`, `sidebar.section`, `sidebar.header`, and `titlebar.end`, plus the `Store`, `Sessions`, `Server`, `Layout`, `Tabs`, `Dialog`, `Commands`, and `System` services.
- In the top-tabs layout, `window.overlay` takes over Home to render the three-pane project browser. In the sidebar layout, groups are shown in the left sidebar.
- The “All” scope matches the native Home projects column (current/used projects plus projects already placed in a group). Older unused projects remain searchable under “All Projects” in the manager.

## Project Structure

```text
opencode-project-groups/
├── plugin.toml                 # Plugin manifest (contract 1.22, declares the doc store)
├── init.js                     # Window half: Home browser, sidebar, manager/search dialogs, commands
├── logic.js                    # Pure data logic: groups, dedupe, search, sorting (Node-testable)
├── icons/                      # Bundled SVG icons (Lucide style)
├── test/logic.test.cjs         # Logic unit tests (no third-party dependencies)
├── docs/                       # README screenshots (demo data)
├── .github/workflows/ci.yml    # GitHub Actions: syntax check + unit tests
├── CHANGELOG.md
├── LICENSE                     # MIT
└── README.md                   # Chinese README (English: README.en.md)
```

## Development & Testing

Requires Node.js 22+ (no third-party dependencies).

```bash
node --check init.js
node --check logic.js
node test/logic.test.cjs
```

The logic tests cover document normalization, directory normalization, project deduplication, session ownership, group create/move/rename/delete, single-group ownership, in-group project reordering, group/project/session sort modes, pinned partitions and unpinning, search, and candidate filtering.

## Security & Privacy

- This repository contains only plugin code, icons, tests, and demo screenshots. It contains **no** API keys, tokens, cookies, account credentials, local databases, or OpenCode config.
- Screenshots use fictional demo projects (`/Users/demo/code/...`) and contain no real project paths or session content.
- At runtime the plugin only reads project and session metadata and stores group data through OpenCode's `Store`. It makes no network requests and does not read credentials.
- `.gitignore` excludes `opencode.json(c)`, `config.local.yaml`, `*.local.yaml`, `.env*`, `signing.key`, `secrets/`, databases, logs, and build output.

## License

[MIT](LICENSE)
