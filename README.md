# OpenCode Project Groups

[![CI](https://github.com/Zhenhui11/opencode-project-groups/actions/workflows/ci.yml/badge.svg)](https://github.com/Zhenhui11/opencode-project-groups/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![OpenCode Desktop](https://img.shields.io/badge/OpenCode%20Desktop-2.7.x-111111)](https://opencode.ai)

**简体中文** | [English](README.en.md)

> 一个用于 **OpenCode Desktop 2.7.x** 的 GUI 插件：把 Home 改造成 **三栏项目浏览器** —— 左侧按分组整理，中间查看所选分组的全部项目，右侧查看所选项目的全部会话，并支持在分组内搜索添加项目、分组/项目/会话排序、右键置顶与删除，以及项目/对话搜索。

> 仅包含插件源码、图标、文档与测试；不包含任何 OpenCode 配置、API Key、Token、账号信息或本地数据。

![Home 三栏项目浏览器](docs/screenshot-home.png)

## 功能

- **Home 三栏项目浏览器**（顶部标签布局）
  - **左栏 · 分组导航**：纵向列出 **全部**（默认选中）、**未分组** 和所有自定义分组；带项目数量与颜色标记。
  - **中栏 · 所有项目**：显示当前分组内的全部项目；标题显示“所有项目”和数量，副标题显示当前范围（全部 / 未分组 / 分组名）。
  - **右栏 · 所有对话**：在中间选择项目后，右侧列出该项目的全部会话；未选择项目时提示“选择项目的所有对话”。
  - 点击会话直接打开；项目行右侧 `+` 或右栏“新建会话”在该项目中新建会话。
  - **搜索项目与对话**：点击顶部搜索框打开“搜索项目与对话”窗口，输入关键词同时搜索项目名称/路径和对话标题/所属项目；结果按项目、对话两栏展示，点击项目定位到它的全部对话，点击对话直接打开。左侧底部保留“自动化 / 设置 / 帮助”入口。
  - **在分组中添加项目**：选中自定义分组后，中栏“所有项目”标题右侧显示 **添加项目** 按钮；空分组显示居中的“添加项目”引导按钮；分组右键菜单同样提供“添加项目”。点击后打开添加窗口，自动聚焦搜索框，可按项目名称或路径搜索，并显示“未分组 / 在 某分组 / 无会话”标签；支持连续添加多个项目，已属于其他分组的项目显示“移入”，添加后即时更新分组项目数、候选列表和本次“已添加 N 个”计数。
- **排序操作**
  - **分组排序**：手动排序 / 名称 / 项目数。手动模式下，选中的分组行显示上移/下移按钮。
  - **项目排序**：手动排序（分组内）/ 最近活跃 / 名称 / 会话数。手动模式下，选中的项目行显示上移/下移按钮。
  - **会话排序**：最近更新 / 最早 / 标题。
  - 排序方式和手动顺序都会自动保存。
- **右键置顶**
  - 在分组、项目或会话上点击右键，选择“置顶分组 / 置顶项目 / 置顶会话”；已置顶时菜单显示“取消置顶”并带勾选标记。
  - 置顶的分组排在分组列表顶部；置顶的项目排在所属分组内顶部（“全部 / 未分组”视图同样优先）；置顶的会话排在项目会话列表顶部。置顶项优先于当前排序方式，取消置顶后回到原排序位置。
  - 置顶的行显示图钉图标，置顶状态自动保存并在重启后保留。Home 三栏、搜索窗口和侧边栏视图均支持右键置顶。
- **右键删除**
  - **删除分组**：右键分组选择“删除分组”，确认后删除分组配置；分组内的项目不会被删除，只会变为未分组。
  - **删除项目**：右键项目选择“删除项目”，确认后把项目从分组、置顶、Home、搜索和侧边栏列表中移除；**不会删除本地文件或对话**。被删除的项目会收在“项目分组管理 → 已删除”中，可随时点击“恢复”重新显示。
  - **删除对话**：右键对话选择“删除对话”，确认后通过 OpenCode 服务端 `DELETE /api/session/<id>` 永久删除该对话及其子对话（无法恢复），并清理本地置顶记录；服务端不可用或请求失败时会提示失败原因。
- **分组管理**
  - 新建、重命名、删除、上移/下移分组，选择分组颜色。
  - 在“全部项目”中用下拉框分配项目；在分组详情中搜索并添加项目，已在其他分组的项目可一键“移入”。
  - 搜索项目名称或路径；一个项目只属于一个分组；删除分组不会删除项目。
- **侧边栏同步显示**（侧边栏布局）
  - 侧边栏出现同样的项目分组区块，支持折叠整个区块或单个分组。
- **本地自动保存**
  - 分组、排序方式、折叠状态、展开的项目保存在 OpenCode 插件存储（`Store.Value("doc")`，`plugin.toml` 声明 `[[stores]] name = "doc"`），重开应用后仍在。
- **随时可用的入口**
  - 标题栏右侧滑杆按钮、Home 左侧“项目”标题右侧滑杆按钮、Home 顶部搜索框，以及命令面板“管理项目分组”“搜索项目与对话”。

![分组管理窗口](docs/screenshot-manager.png)

![搜索项目与对话](docs/screenshot-search.png)

![在分组中添加项目](docs/screenshot-add-project.png)

![右键置顶菜单](docs/screenshot-pin.png)

![删除项目确认窗口](docs/screenshot-delete.png)

## 安装

### 方式一：直接克隆到全局插件目录（推荐）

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

### 方式二：手动复制

把以下内容复制到 `~/.config/opencode/plugins/project-groups/`：

```text
plugin.toml
init.js
logic.js
icons/
```

## 使用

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
4. 手动排序：把分组排序设为“手动排序”后，选中左栏分组，用行尾的上/下箭头调整分组顺序；把项目排序设为“手动排序”后，选中中栏项目，用行尾的上/下箭头调整组内顺序。手动排序只在未置顶/置顶同类项内交换，不会跨过置顶分区。
5. 置顶：在分组、项目或会话上点击右键，选择“置顶分组 / 置顶项目 / 置顶会话”，即可把该项移到所在列表顶部；再次右键选择“取消置顶”恢复。置顶项会显示图钉图标。
6. 删除：在分组、项目或对话上点击右键，选择“删除分组 / 删除项目 / 删除对话”，在确认窗口中确认即可。删除项目只会从列表隐藏并可在“项目分组管理 → 已删除”恢复；删除分组不会删除项目；删除对话会永久删除对话及其子对话，无法恢复。
7. 添加项目：在 Home 左栏选中一个分组，点击中栏“所有项目”标题右侧的“添加项目”（空分组点击居中引导按钮）；也可以右键分组选择“添加项目”。在添加窗口搜索项目名称或路径，点击“添加 / 移入”即可加入当前分组，可连续添加多个，完成后点击“完成”或关闭窗口。

## 兼容性

- 目标版本：**OpenCode Desktop 2.7.x**（GUI 插件 API 为实验性，contract `1.22`）。
- 插件使用 GUI 插件槽位：`window.overlay`、`sidebar.section`、`sidebar.header`、`titlebar.end`，以及 `Store`、`Sessions`、`Server`、`Layout`、`Tabs`、`Dialog`、`Commands`、`System`、`Menu`、`Toast` 服务；声明 `server-write` 能力，仅用于用户确认删除对话时向当前 OpenCode 服务发送 `DELETE /api/session/<id>`。
- 顶部标签布局下，Home 的三栏项目浏览器由 `window.overlay` 接管显示；侧边栏布局下，分组显示在左侧边栏。
- “删除项目”是插件列表层面的隐藏/移除，不会删除磁盘文件或对话，也不会修改 OpenCode 服务端项目记录；删除对话会真正删除 OpenCode 服务端会话并不可恢复。
- “全部”范围与原生左侧项目栏一致（当前/已使用项目 + 已加入分组的项目）；更早未使用的项目可在管理窗口的“全部项目”里搜索。

## 项目结构

```text
opencode-project-groups/
├── plugin.toml                 # 插件清单（contract 1.22，声明 doc 存储）
├── init.js                     # 窗口半边：Home 三栏浏览器、侧边栏、管理/搜索对话框、命令
├── logic.js                    # 纯数据逻辑：分组、去重、搜索、排序、置顶与删除/隐藏（可在 Node 中单独测试）
├── icons/                      # 插件自带 SVG 图标（Lucide 风格）
├── test/logic.test.cjs         # 逻辑单元测试（无第三方依赖）
├── docs/                       # README 截图（演示数据）
├── .github/workflows/ci.yml    # GitHub Actions：语法检查 + 单元测试
├── CHANGELOG.md
├── LICENSE                     # MIT
└── README.md                   # 中文说明（English: README.en.md）
```

## 开发与测试

要求：Node.js 22+（无第三方依赖）。

```bash
node --check init.js
node --check logic.js
node test/logic.test.cjs
```

逻辑测试覆盖：文档归一化、目录规范化、项目去重、会话归属、分组创建/移动/重命名/删除、项目唯一归属、组内项目排序、分组/项目/会话排序方式、置顶分区与取消置顶、删除/隐藏与恢复项目、清理已删除对话的置顶记录、搜索与候选项目过滤。

## 安全与隐私

- 仓库只包含插件代码、图标、测试和演示截图，**不包含**任何 API Key、Token、Cookie、账号凭据、本地数据库或 OpenCode 配置。
- 截图使用虚构的演示项目（`/Users/demo/code/...`），不含真实项目路径或会话内容。
- 插件运行时只读取项目和会话元数据，并通过 OpenCode 的 `Store` 保存分组数据；仅在用户确认删除对话时向当前 OpenCode 服务发送 `DELETE /api/session/<id>` 请求，不访问外部网络，不读取凭据。
- `.gitignore` 已忽略 `opencode.json(c)`、`config.local.yaml`、`*.local.yaml`、`.env*`、`signing.key`、`secrets/`、数据库、日志和构建产物。

## License

[MIT](LICENSE)
