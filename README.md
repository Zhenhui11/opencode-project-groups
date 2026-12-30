# OpenCode Project Groups

[![CI](https://github.com/Zhenhui11/opencode-project-groups/actions/workflows/ci.yml/badge.svg)](https://github.com/Zhenhui11/opencode-project-groups/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![OpenCode Desktop](https://img.shields.io/badge/OpenCode%20Desktop-2.7.x-111111)](https://opencode.ai)

一个用于 **OpenCode Desktop 2.7.x** 的 GUI 插件：把 Home 左侧的“项目”列表按自定义分组整理，并提供默认的 **全部 / 未分组** 分栏，方便检查有没有漏掉的项目。

> 仅包含插件源码、图标、文档与测试；不包含任何 OpenCode 配置、API Key、Token、账号信息或本地数据。

![Home 左侧项目分组](docs/screenshot-home.png)

## 功能

- **Home 左侧项目栏分组**（顶部标签布局）
  - 默认选中 **全部**：按“自定义分组 + 未分组”展示当前全部项目，每个项目只出现一次。
  - **未分组** 分栏：只显示尚未加入任何分组的项目，方便核对是否有遗漏。
  - **每个分组一个分栏**：点击只看该组；分组区块可折叠/展开。
  - 点击项目可展开最近 6 个会话，点击会话直接打开；项目右侧 `+` 在该项目中新建会话。
  - 底部保留“自动化 / 设置 / 帮助”入口。
- **分组管理**
  - 新建、重命名、删除、上移/下移分组，选择分组颜色。
  - 在“全部项目”中用下拉框分配项目；在分组详情中搜索并添加项目，已在其他分组的项目可一键“移入”。
  - 搜索项目名称或路径；一个项目只属于一个分组；删除分组不会删除项目。
- **侧边栏同步显示**（侧边栏布局）
  - 侧边栏出现同样的项目分组区块，支持折叠整个区块或单个分组。
- **本地自动保存**
  - 分组、折叠状态、展开的项目保存在 OpenCode 插件存储（`Store.Value("doc")`，`plugin.toml` 声明 `[[stores]] name = "doc"`），重开应用后仍在。
- **随时可用的入口**
  - 标题栏右侧滑杆按钮、Home 左侧“项目”标题右侧滑杆按钮、命令面板“管理项目分组”。

![分组管理窗口](docs/screenshot-manager.png)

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

1. 打开 OpenCode Desktop 的 **Home** 页面，查看左侧“项目”栏。
2. 默认在 **全部** 分栏：显示你设计的分组和“未分组”区块；点击 **未分组** 可单独检查尚未归类的项目。
3. 点击“项目”标题右侧的滑杆图标（或标题栏右侧滑杆按钮）打开 **项目分组管理**：
   - 新建分组并命名；
   - 在右侧“添加项目”中搜索并点击“添加”；
   - 或在“全部项目”中用每行的下拉框选择分组。
4. 在左侧展开分组和项目，点击会话打开；点击 `+` 新建会话。

## 兼容性

- 目标版本：**OpenCode Desktop 2.7.x**（GUI 插件 API 为实验性，contract `1.22`）。
- 插件使用 GUI 插件槽位：`window.overlay`、`sidebar.section`、`sidebar.header`、`titlebar.end`，以及 `Store`、`Sessions`、`Server`、`Layout`、`Tabs`、`Dialog`、`Commands`、`System` 服务。
- 顶部标签布局下，Home 左侧项目栏由 `window.overlay` 接管显示；侧边栏布局下，分组显示在左侧边栏。
- “全部”分栏范围与原生左侧项目栏一致（当前/已使用项目 + 已加入分组的项目）；更早未使用的项目可在管理窗口的“全部项目”里搜索。

## 项目结构

```text
opencode-project-groups/
├── plugin.toml                 # 插件清单（contract 1.22，声明 doc 存储）
├── init.js                     # 窗口半边：Home 左侧分组栏、侧边栏、管理对话框、命令
├── logic.js                    # 纯数据逻辑：分组、去重、搜索、移动（可在 Node 中单独测试）
├── icons/                      # 插件自带 SVG 图标（Lucide 风格）
├── test/logic.test.cjs         # 逻辑单元测试（无第三方依赖）
├── docs/                       # README 截图（演示数据）
├── .github/workflows/ci.yml    # GitHub Actions：语法检查 + 单元测试
├── CHANGELOG.md
├── LICENSE                     # MIT
└── README.md
```

## 开发与测试

要求：Node.js 22+（无第三方依赖）。

```bash
node --check init.js
node --check logic.js
node test/logic.test.cjs
```

逻辑测试覆盖：文档归一化、目录规范化、项目去重、会话归属、分组创建/移动/重命名/删除、项目唯一归属、搜索与候选项目过滤。

## 安全与隐私

- 仓库只包含插件代码、图标、测试和演示截图，**不包含**任何 API Key、Token、Cookie、账号凭据、本地数据库或 OpenCode 配置。
- 截图使用虚构的演示项目（`/Users/demo/code/...`），不含真实项目路径或会话内容。
- 插件运行时只读取项目和会话元数据，并通过 OpenCode 的 `Store` 保存分组数据；不发送网络请求，不读取凭据。
- `.gitignore` 已忽略 `opencode.json(c)`、`config.local.yaml`、`*.local.yaml`、`.env*`、`signing.key`、`secrets/`、数据库、日志和构建产物。

## License

[MIT](LICENSE)
