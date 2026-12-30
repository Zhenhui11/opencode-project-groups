# OpenCode Project Groups

[![CI](https://github.com/Zhenhui11/opencode-project-groups/actions/workflows/ci.yml/badge.svg)](https://github.com/Zhenhui11/opencode-project-groups/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![OpenCode Desktop](https://img.shields.io/badge/OpenCode%20Desktop-2.7.x-111111)](https://opencode.ai)

**简体中文** | [English](#english)

> 一个用于 **OpenCode Desktop 2.7.x** 的 GUI 插件：把 Home 改造成 **三栏项目浏览器** —— 左侧按分组整理，中间查看所选分组的全部项目，右侧查看所选项目的全部会话，并支持分组/项目/会话排序。  
> A GUI plugin for **OpenCode Desktop 2.7.x** that turns Home into a **three-pane project browser**: groups on the left, all projects of the selected group in the middle, and all sessions of the selected project on the right — with sorting for groups, projects, and sessions.

> 仅包含插件源码、图标、文档与测试；不包含任何 OpenCode 配置、API Key、Token、账号信息或本地数据。  
> Contains only plugin source code, icons, docs, and tests. No OpenCode config, API keys, tokens, account data, or local data are included.

![Home 三栏项目浏览器 / Home three-pane project browser](docs/screenshot-home.png)

---

## 简体中文

### 功能

- **Home 三栏项目浏览器**（顶部标签布局）
  - **左栏 · 分组导航**：纵向列出 **全部**（默认选中）、**未分组** 和所有自定义分组；带项目数量与颜色标记。
  - **中栏 · 所有项目**：显示当前分组内的全部项目；标题显示“所有项目”和数量，副标题显示当前范围（全部 / 未分组 / 分组名）。
  - **右栏 · 所有对话**：在中间选择项目后，右侧列出该项目的全部会话；未选择项目时提示“选择项目的所有对话”。
  - 点击会话直接打开；项目行右侧 `+` 或右栏“新建会话”在该项目中新建会话。
  - **搜索项目与对话**：点击顶部搜索框打开“搜索项目与对话”窗口，输入关键词同时搜索项目名称/路径和对话标题/所属项目；结果按项目、对话两栏展示，点击项目定位到它的全部对话，点击对话直接打开。左侧底部保留“自动化 / 设置 / 帮助”入口。
- **排序操作**
  - **分组排序**：手动排序 / 名称 / 项目数。手动模式下，选中的分组行显示上移/下移按钮。
  - **项目排序**：手动排序（分组内）/ 最近活跃 / 名称 / 会话数。手动模式下，选中的项目行显示上移/下移按钮。
  - **会话排序**：最近更新 / 最早 / 标题。
  - 排序方式和手动顺序都会自动保存。
- **分组管理**
  - 新建、重命名、删除、上移/下移分组，选择分组颜色。
  - 在“全部项目”中用下拉框分配项目；在分组详情中搜索并添加项目，已在其他分组的项目可一键“移入”。
  - 搜索项目名称或路径；一个项目只属于一个分组；删除分组不会删除项目。
- **侧边栏同步显示**（侧边栏布局）
  - 侧边栏出现同样的项目分组区块，支持折叠整个区块或单个分组。
- **本地自动保存**
  - 分组、排序方式、折叠状态、展开的项目保存在 OpenCode 插件存储（`Store.Value("doc")`，`plugin.toml` 声明 `[[stores]] name = "doc"`），重开应用后仍在。
- **随时可用的入口**
  - 标题栏右侧滑杆按钮、Home 左侧“项目”标题右侧滑杆按钮、命令面板“管理项目分组”。

![分组管理窗口 / Group manager dialog](docs/screenshot-manager.png)

![搜索项目与对话 / Search projects and conversations](docs/screenshot-search.png)

### 安装

#### 方式一：直接克隆到全局插件目录（推荐）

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

重启或刷新 OpenCode Desktop 后，在 **Settings → Extensions → Plugins** 找到“项目分组”，点击 **启用**。之后可在该页面点击 **Reload** 重新加载。

> 只需要克隆本仓库即可；不要把 `opencode.json`、`config.local.yaml`、`.env`、`signing.key` 等配置或密钥文件放进插件目录。

#### 方式二：手动复制

把以下内容复制到 `~/.config/opencode/plugins/project-groups/`：

```text
plugin.toml
init.js
logic.js
icons/
```

### 使用

1. 打开 OpenCode Desktop 的 **Home** 页面，看到三栏布局：
   - 左栏选择分组（默认 **全部**；点击 **未分组** 可检查尚未归类的项目）。
   - 中栏显示该分组下的 **所有项目**；可切换排序方式（最近活跃 / 名称 / 会话数，分组内还可手动排序）。
   - 点击中栏项目，右栏显示该项目的 **所有对话**；可切换会话排序并点击会话打开。
2. 点击顶部“搜索项目或对话…”打开搜索窗口，输入关键词：
   - 左栏显示匹配的项目（名称或路径），点击即可回到 Home 并定位到该项目的全部对话；
   - 右栏显示匹配的对话（标题或所属项目），点击直接打开该会话；
   - 清空搜索或关闭窗口即可返回三栏布局。
3. 点击“项目”标题右侧的滑杆图标（或标题栏右侧滑杆按钮）打开 **项目分组管理**：
   - 新建分组并命名；
   - 在右侧“添加项目”中搜索并点击“添加”；
   - 或在“全部项目”中用每行的下拉框选择分组。
4. 手动排序：把分组排序设为“手动排序”后，选中左栏分组，用行尾的上/下箭头调整分组顺序；把项目排序设为“手动排序”后，选中中栏项目，用行尾的上/下箭头调整组内顺序。

### 兼容性

- 目标版本：**OpenCode Desktop 2.7.x**（GUI 插件 API 为实验性，contract `1.22`）。
- 插件使用 GUI 插件槽位：`window.overlay`、`sidebar.section`、`sidebar.header`、`titlebar.end`，以及 `Store`、`Sessions`、`Server`、`Layout`、`Tabs`、`Dialog`、`Commands`、`System` 服务。
- 顶部标签布局下，Home 的三栏项目浏览器由 `window.overlay` 接管显示；侧边栏布局下，分组显示在左侧边栏。
- “全部”范围与原生左侧项目栏一致（当前/已使用项目 + 已加入分组的项目）；更早未使用的项目可在管理窗口的“全部项目”里搜索。

### 项目结构

```text
opencode-project-groups/
├── plugin.toml                 # 插件清单（contract 1.22，声明 doc 存储）
├── init.js                     # 窗口半边：Home 三栏浏览器、侧边栏、管理对话框、命令
├── logic.js                    # 纯数据逻辑：分组、去重、搜索、排序（可在 Node 中单独测试）
├── icons/                      # 插件自带 SVG 图标（Lucide 风格）
├── test/logic.test.cjs         # 逻辑单元测试（无第三方依赖）
├── docs/                       # README 截图（演示数据）
├── .github/workflows/ci.yml    # GitHub Actions：语法检查 + 单元测试
├── CHANGELOG.md
├── LICENSE                     # MIT
└── README.md
```

### 开发与测试

要求：Node.js 22+（无第三方依赖）。

```bash
node --check init.js
node --check logic.js
node test/logic.test.cjs
```

逻辑测试覆盖：文档归一化、目录规范化、项目去重、会话归属、分组创建/移动/重命名/删除、项目唯一归属、组内项目排序、分组/项目/会话排序方式、搜索与候选项目过滤。

### 安全与隐私

- 仓库只包含插件代码、图标、测试和演示截图，**不包含**任何 API Key、Token、Cookie、账号凭据、本地数据库或 OpenCode 配置。
- 截图使用虚构的演示项目（`/Users/demo/code/...`），不含真实项目路径或会话内容。
- 插件运行时只读取项目和会话元数据，并通过 OpenCode 的 `Store` 保存分组数据；不发送网络请求，不读取凭据。
- `.gitignore` 已忽略 `opencode.json(c)`、`config.local.yaml`、`*.local.yaml`、`.env*`、`signing.key`、`secrets/`、数据库、日志和构建产物。

### License

[MIT](LICENSE)

---

## English

### Features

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
- **Group management**
  - Create, rename, delete, move groups up/down, and pick a group color.
  - Assign projects from “All Projects” with a per-row dropdown, or search and add projects inside a group; projects in another group can be moved with one click.
  - Search by project name or path. A project belongs to only one group; deleting a group never deletes projects.
- **Sidebar integration** (sidebar layout)
  - The same grouped project section appears in the sidebar, and both the whole section and individual groups can be collapsed.
- **Local auto-save**
  - Groups, sort modes, collapsed state, and expanded projects are stored in OpenCode plugin storage (`Store.Value("doc")`; `plugin.toml` declares `[[stores]] name = "doc"`) and survive restarts.
- **Always-available entry points**
  - The sliders button at the end of the titlebar, the sliders button beside “Projects” on Home, and the “Manage Project Groups” command in the command palette.

### Installation

#### Option 1: Clone into the global plugins directory (recommended)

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

#### Option 2: Copy manually

Copy the following into `~/.config/opencode/plugins/project-groups/`:

```text
plugin.toml
init.js
logic.js
icons/
```

### Usage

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
4. Manual sorting: set group sorting to “Manual” and use the up/down arrows on the selected group row; set project sorting to “Manual” and use the up/down arrows on the selected project row.

### Compatibility

- Target: **OpenCode Desktop 2.7.x** (the GUI plugin API is experimental; contract `1.22`).
- Uses the GUI plugin slots `window.overlay`, `sidebar.section`, `sidebar.header`, and `titlebar.end`, plus the `Store`, `Sessions`, `Server`, `Layout`, `Tabs`, `Dialog`, `Commands`, and `System` services.
- In the top-tabs layout, `window.overlay` takes over Home to render the three-pane project browser. In the sidebar layout, groups are shown in the left sidebar.
- The “All” scope matches the native Home projects column (current/used projects plus projects already placed in a group). Older unused projects remain searchable under “All Projects” in the manager.

### Project Structure

```text
opencode-project-groups/
├── plugin.toml                 # Plugin manifest (contract 1.22, declares the doc store)
├── init.js                     # Window half: Home browser, sidebar, manager dialog, commands
├── logic.js                    # Pure data logic: groups, dedupe, search, sorting (Node-testable)
├── icons/                      # Bundled SVG icons (Lucide style)
├── test/logic.test.cjs         # Logic unit tests (no third-party dependencies)
├── docs/                       # README screenshots (demo data)
├── .github/workflows/ci.yml    # GitHub Actions: syntax check + unit tests
├── CHANGELOG.md
├── LICENSE                     # MIT
└── README.md
```

### Development & Testing

Requires Node.js 22+ (no third-party dependencies).

```bash
node --check init.js
node --check logic.js
node test/logic.test.cjs
```

The logic tests cover document normalization, directory normalization, project deduplication, session ownership, group create/move/rename/delete, single-group ownership, in-group project reordering, group/project/session sort modes, search, and candidate filtering.

### Security & Privacy

- This repository contains only plugin code, icons, tests, and demo screenshots. It contains **no** API keys, tokens, cookies, account credentials, local databases, or OpenCode config.
- Screenshots use fictional demo projects (`/Users/demo/code/...`) and contain no real project paths or session content.
- At runtime the plugin only reads project and session metadata and stores group data through OpenCode's `Store`. It makes no network requests and does not read credentials.
- `.gitignore` excludes `opencode.json(c)`, `config.local.yaml`, `*.local.yaml`, `.env*`, `signing.key`, `secrets/`, databases, logs, and build output.

### License

[MIT](LICENSE)
