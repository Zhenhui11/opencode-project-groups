# OpenCode Project Groups

[![CI](https://github.com/Zhenhui11/opencode-project-groups/actions/workflows/ci.yml/badge.svg)](https://github.com/Zhenhui11/opencode-project-groups/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![OpenCode Desktop](https://img.shields.io/badge/OpenCode%20Desktop-2.7.x-111111)](https://opencode.ai)

[简体中文](README.md) | **English**

> A GUI plugin for **OpenCode Desktop 2.7.x** that turns Home into a **three-pane project browser**: groups on the left, all projects of the selected group in the middle, and all sessions of the selected project on the right — with in-group project search and adding, sorting for groups, projects, and sessions, right-click pinning and deletion, plus project and conversation search.

> Contains only plugin source code, icons, docs, and tests. No OpenCode config, API keys, tokens, account data, or local data are included.

![Home three-pane project browser](docs/screenshot-home.png)

## Features

- **Three-pane project browser on Home** (top-tabs layout)
  - **Left pane · Groups**: lists **All** (selected by default), **Ungrouped**, and every custom group vertically, with project counts and color dots.
  - **Middle pane · All Projects**: shows all projects in the selected group; the header shows “All Projects” and the count, with the current scope (All / Ungrouped / group name) underneath.
  - **Right pane · All Conversations**: selecting a project in the middle lists all of its sessions on the right; when no project is selected, it shows “Select a project to see all conversations”.
  - Click a session to open it. Use `+` on a project row or “New Session” in the right pane to start a new session in that project.
  - **Open project (without creating a session)**: click the folder-plus button to the right of the “Projects” heading in the left pane and choose a local folder. The project is registered and shown in Home: if it is already in a group, that group is selected; otherwise “Ungrouped” is selected, and the project is selected with its existing conversations shown on the right (a new project shows that it has no conversations yet). **No draft is created and no new session is opened automatically**; click “New Session” on the right when you are ready to chat. Remote servers still use the host folder picker.
  - **Search projects and conversations**: click the top search box to open the “Search Projects & Conversations” dialog. Type a keyword to search project names/paths and conversation titles/project names at once; results are split into Projects and Conversations — click a project to jump to all of its conversations, or click a conversation to open it directly. “Automations / Settings / Help” stay at the bottom of the left pane.
  - **Add projects within a group**: when a custom group is selected, an **Add Project** button appears to the right of the “All Projects” header in the middle pane; an empty group shows a centered “Add Project” call-to-action; the group context menu also offers “Add Project”. The dialog focuses its search box automatically, lets you search by project name or path, and labels each candidate as “Ungrouped / In <group> / No sessions”. You can add several projects in a row; projects in another group show “Move here”, and the group count, candidate list, and “Added N” counter update immediately.
- **Sorting**
  - **Groups**: Manual / Name / Project count. In manual mode, the selected group row shows up/down buttons.
  - **Projects**: Manual (within a group) / Recently active / Name / Session count. In manual mode, the selected project row shows up/down buttons.
  - **Sessions**: Recently updated / Oldest / Title.
  - Sort modes and manual order are saved automatically.
- **Right-click pinning**
  - Right-click a group, project, or session and choose “Pin Group / Pin Project / Pin Session”; when already pinned, the menu shows “Unpin” with a check mark.
  - Pinned groups move to the top of the groups list; pinned projects move to the top of their group (and are also prioritized in the All / Ungrouped views); pinned sessions move to the top of the project’s session list. Pinned items take precedence over the current sort mode, and unpinning returns them to their original sorted position.
  - Pinned rows show a pin icon, and pinned state is saved automatically across restarts. Pinning works in the Home three-pane view, the search dialog, and the sidebar view.
- **Right-click deletion**
  - **Delete group**: right-click a group and choose “Delete Group”. After confirmation, the group configuration is removed; its projects are not deleted and become ungrouped.
  - **Delete project**: right-click a project and choose “Delete Project”. After confirmation, the project is removed from groups, pins, Home, search, and the sidebar list; **no local files or conversations are deleted**. Deleted projects stay under “Project Groups Manager → Deleted” and can be restored at any time with “Restore”.
  - **Delete conversation**: right-click a conversation and choose “Delete Conversation”. After confirmation, the plugin calls the OpenCode server's `DELETE /api/session/<id>` to permanently delete the conversation and its subagents (this cannot be undone) and cleans up local pin records. If the server is offline or the request fails, the failure reason is shown.
- **Group management**
  - Create, rename, delete, move groups up/down, and pick a group color.
  - Assign projects from “All Projects” with a per-row dropdown, or search and add projects inside a group; projects in another group can be moved with one click.
  - Search by project name or path. After the manager opens, its search box retries focus until the dialog is ready, so you can type immediately; click a found project row or the ↗ button at its end to open the project: the manager closes, returns to Home, selects the project's group, and shows all of its conversations.
  - A project belongs to only one group; deleting a group never deletes projects.
- **Sidebar integration** (sidebar layout)
  - The same grouped project section appears in the sidebar, and both the whole section and individual groups can be collapsed.
- **Local auto-save**
  - Groups, sort modes, collapsed state, expanded projects, pin/delete records, and opened projects (`openedProjects`) are stored in OpenCode plugin storage (`Store.Value("doc")`; `plugin.toml` declares `[[stores]] name = "doc"`) and survive restarts.
- **Always-available entry points**
  - The sliders button at the end of the titlebar, the sliders button beside “Projects” on Home, the top search bar on Home, and the “Manage Project Groups” / “Search Projects & Conversations” commands in the command palette.

![Open project (selects the project without opening a session)](docs/screenshot-open-project.png)

![Group manager dialog](docs/screenshot-manager.png)

![Search projects and conversations](docs/screenshot-search.png)

![Add projects within a group](docs/screenshot-add-project.png)

![Right-click pinning menu](docs/screenshot-pin.png)

![Delete project confirmation](docs/screenshot-delete.png)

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
   - Type a name or path in the “All Projects / Ungrouped” search box to filter immediately; click a found project row or the ↗ button at its end to close the manager, return to Home, and open that project with all of its conversations.
4. Manual sorting: set group sorting to “Manual” and use the up/down arrows on the selected group row; set project sorting to “Manual” and use the up/down arrows on the selected project row. Manual movement swaps within the same pinned/unpinned partition and never crosses it.
5. Pinning: right-click a group, project, or session and choose “Pin Group / Pin Project / Pin Session” to move it to the top of its list; right-click again and choose “Unpin” to restore it. Pinned items show a pin icon.
6. Deletion: right-click a group, project, or conversation and choose “Delete Group / Delete Project / Delete Conversation”, then confirm in the dialog. Deleting a project only hides it from the plugin's lists and it can be restored under “Project Groups Manager → Deleted”; deleting a group never deletes projects; deleting a conversation permanently removes the conversation and its subagents and cannot be undone.
7. Adding projects: select a group in the Home left pane and click **Add Project** to the right of the “All Projects” header in the middle pane (or use the centered button in an empty group); you can also right-click a group and choose “Add Project”. Search by project name or path and click “Add / Move here” to add it to the current group. Add as many as you like, then click “Done” or close the dialog.
8. Opening a project: click the folder-plus button to the right of the “Projects” heading in the left pane and choose a folder. It is registered and selected in Home only — no draft is created and no new session is opened automatically. Click “New Session” on the right when you want to start chatting.

## Compatibility

- Target: **OpenCode Desktop 2.7.x** (the GUI plugin API is experimental; contract `1.22`).
- Uses the GUI plugin slots `window.overlay`, `sidebar.section`, `sidebar.header`, and `titlebar.end`, plus the `Store`, `Sessions`, `Server`, `Layout`, `Tabs`, `Dialog`, `Commands`, `System`, `Workspace`, `Menu`, and `Toast` services; declares the `server-write` capability, used only to send `DELETE /api/session/<id>` to the current OpenCode server when the user confirms deleting a conversation.
- In the top-tabs layout, `window.overlay` takes over Home to render the three-pane project browser. In the sidebar layout, groups are shown in the left sidebar.
- For local servers, “Open Project” picks a folder through `Workspace.PickDirectoryAsync` and calls `GET /api/location` to register the project with OpenCode; it only updates Home's selection and never creates a session. Remote servers fall back to the host's `Layout.OpenProject`.
- “Delete Project” hides/removes a project at the plugin-list level only; it does not delete files on disk or conversations, and it does not modify OpenCode server project records. Deleting a conversation does permanently delete the OpenCode server session and cannot be undone.
- The “All” scope matches the native Home projects column (current/used projects + explicitly opened projects + projects already placed in a group). Older unused projects remain searchable under “All Projects” in the manager.

## Project Structure

```text
opencode-project-groups/
├── plugin.toml                 # Plugin manifest (contract 1.22, declares the doc store)
├── init.js                     # Window half: Home browser, sidebar, manager/search dialogs, commands
├── logic.js                    # Pure data logic: groups, dedupe, search, sorting, pinning, deletion/hiding (Node-testable)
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

The logic tests cover document normalization, directory normalization, project deduplication, session ownership, group create/move/rename/delete, single-group ownership, in-group project reordering, group/project/session sort modes, pinned partitions and unpinning, deleting/hiding and restoring projects, opened-project visibility, clearing pinned records of deleted conversations, search, and candidate filtering.

## Security & Privacy

- This repository contains only plugin code, icons, tests, and demo screenshots. It contains **no** API keys, tokens, cookies, account credentials, local databases, or OpenCode config.
- Screenshots use fictional demo projects (`/Users/demo/code/...`) and contain no real project paths or session content.
- At runtime the plugin only reads project and session metadata and stores group data through OpenCode's `Store`. It sends `DELETE /api/session/<id>` to the current OpenCode server only when the user confirms deleting a conversation; it makes no external network requests and does not read credentials.
- `.gitignore` excludes `opencode.json(c)`, `config.local.yaml`, `*.local.yaml`, `.env*`, `signing.key`, `secrets/`, databases, logs, and build output.

## License

[MIT](LICENSE)
