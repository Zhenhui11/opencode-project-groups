const plugin = require("@opencode/plugin")
const ui = require("@opencode/ui")
const L = require("./logic.js")

const AVATAR_COLORS = [
  "avatar-orange",
  "avatar-yellow",
  "avatar-cyan",
  "avatar-green",
  "avatar-red",
  "avatar-pink",
  "avatar-blue",
  "avatar-purple",
]

function hashString(text) {
  let hash = 0
  const value = String(text || "")
  for (let i = 0; i < value.length; i++) hash = (hash * 31 + value.charCodeAt(i)) >>> 0
  return hash
}

module.exports = plugin.defineWindow((ctx) => {
  const Store = ctx.GetService("Store")
  const Sessions = ctx.GetService("Sessions")
  const Server = ctx.GetService("Server")
  const Servers = ctx.GetService("Servers")
  const Layout = ctx.GetService("Layout")
  const Tabs = ctx.GetService("Tabs")
  const Dialog = ctx.GetService("Dialog")
  const App = ctx.GetService("App")
  const Commands = ctx.GetService("Commands")
  const System = ctx.GetService("System")
  const Workspace = ctx.GetService("Workspace")
  const Menu = ctx.GetService("Menu")
  const Toast = ctx.GetService("Toast")

  const changed = ctx.CreateSignal()
  const docStore = Store.Value("doc", L.emptyDoc())

  const searchEditor = ctx.CreateEditor("")
  const newNameEditor = ctx.CreateEditor("")
  const renameEditor = ctx.CreateEditor("")
  const homeSearchEditor = ctx.CreateEditor("")

  const dialog = {
    view: "all",
    search: "",
    newName: "",
    renameId: "",
    renameText: "",
    confirmDeleteId: "",
    newColor: L.COLORS[0].token,
    addGroupId: "",
  }

  let catalogVersion = 0
  let docCache = { version: -1, doc: L.emptyDoc() }
  let homeTab = "all"
  let homeProjectKey = ""
  let searchQuery = ""
  let searchOpening = false
  let addProjectCount = 0
  let openingProject = false
  // Set by the sidebar slot during a render pass. On Home, the overlay replaces the native
  // projects column only when the navigation sidebar is not mounted (top-tabs layout or a
  // collapsed sidebar); a mounted sidebar already shows the groups itself.
  let sidebarRenderedOnRoute = false

  // ---- reactive wiring ----------------------------------------------------

  searchEditor.Changed.Connect((text) => {
    dialog.search = text || ""
    changed.Fire()
  })
  newNameEditor.Changed.Connect((text) => {
    dialog.newName = text || ""
    changed.Fire()
  })
  renameEditor.Changed.Connect((text) => {
    dialog.renameText = text || ""
    changed.Fire()
  })
  homeSearchEditor.Changed.Connect((text) => {
    searchQuery = text || ""
    changed.Fire()
  })

  docStore.Changed.Connect(() => changed.Fire())
  Sessions.Changed.Connect(() => changed.Fire())
  Sessions.RoutedChanged.Connect(() => changed.Fire())
  Servers.Changed.Connect(() => changed.Fire())
  Server.Connected.Connect(() => changed.Fire())
  Server.OnEvent("project.", { allServers: true }).Connect(() => refreshCatalog())
  App.RouteChanged.Connect(() => {
    sidebarRenderedOnRoute = false
    changed.Fire()
  })

  function getDoc() {
    const version = docStore.Version()
    if (docCache.version !== version) {
      docCache = { version, doc: L.normalizeDoc(docStore.Get()) }
    }
    return docCache.doc
  }

  function commit(next) {
    docStore.Set(next)
    changed.Fire()
  }

  function refreshCatalog() {
    catalogVersion += 1
    try {
      Server.Invalidate("/api/project")
    } catch (error) {
      // The server can be offline in fixture scenes; the next render falls back to sessions.
    }
    changed.Fire()
  }

  function currentServerKey() {
    try {
      return Servers.Current() || undefined
    } catch (error) {
      return undefined
    }
  }

  function catalogFor(server) {
    if (!Server.IsLive()) {
      return { items: [], generation: 0, status: "offline", error: "" }
    }
    try {
      const resource = Server.Resource(
        "/api/project",
        "project-groups-" + catalogVersion,
        false,
        { server: server || undefined },
      )
      let items = []
      if (resource && resource.json) {
        if (Array.isArray(resource.json)) items = resource.json
        else if (Array.isArray(resource.json.data)) items = resource.json.data
      }
      return {
        items,
        generation: resource ? resource.generation || 0 : 0,
        status: resource ? resource.status : "loading",
        error: (resource && resource.error) || "",
      }
    } catch (error) {
      return { items: [], generation: 0, status: "error", error: String((error && error.message) || error) }
    }
  }

  function projectData(server) {
    const catalog = catalogFor(server)
    const sessions = Sessions.List(server ? { server } : undefined)
    const projects = L.buildProjectMap(catalog.items, sessions)
    return { catalog, sessions, projects }
  }

  // ---- actions ------------------------------------------------------------

  function focusEditor(editor, options) {
    const opts = options || {}
    const delays = opts.retry ? [0.06, 0.12, 0.2, 0.25, 0.3] : [0.05]
    task.spawn(async () => {
      for (const delay of delays) {
        await task.wait(delay)
        try {
          if (opts.stopWhenTyping && editor.Text()) return
          editor.Focus()
          if (opts.selectAll !== false) editor.SelectAll()
        } catch (error) {
          // Focus is a convenience only.
        }
      }
    })
  }

  function focusSearchRetry() {
    focusEditor(searchEditor, { retry: true, stopWhenTyping: true })
  }

  function setSearch(text) {
    const next = text || ""
    dialog.search = next
    if (searchEditor.Text() !== next) searchEditor.SetText(next)
    changed.Fire()
  }

  function selectView(viewId) {
    dialog.view = viewId
    dialog.renameId = ""
    dialog.renameText = ""
    dialog.confirmDeleteId = ""
    dialog.search = ""
    if (searchEditor.Text() !== "") searchEditor.SetText("")
    changed.Fire()
    if (viewId !== "new") focusSearchRetry()
  }

  function openManager(groupId, options) {
    const doc = getDoc()
    dialog.renameId = ""
    dialog.renameText = ""
    dialog.confirmDeleteId = ""
    dialog.search = ""
    if (searchEditor.Text() !== "") searchEditor.SetText("")

    const wantsNew = !!(options && options.newGroup)
    const targetGroup = groupId && doc.groups.some((group) => group.id === groupId) ? groupId : ""

    if (wantsNew || (!targetGroup && doc.groups.length === 0)) {
      dialog.view = "new"
      dialog.newColor = L.nextGroupColor(doc)
      const name = L.defaultNewGroupName(doc)
      newNameEditor.SetText(name)
      dialog.newName = name
    } else if (targetGroup) {
      dialog.view = targetGroup
    } else {
      dialog.view = "all"
    }

    changed.Fire()
    Dialog.Open("manage")
    refreshCatalog()
    if (dialog.view === "new") focusEditor(newNameEditor)
    else focusSearchRetry()
  }

  function openProjectFolder() {
    if (openingProject) return
    const server = currentServerKey()
    if (server && server !== "local") {
      // Remote servers use the host's own picker; local projects stay in Home without a draft.
      Layout.OpenProject(server)
      return
    }
    openingProject = true
    task.spawn(async () => {
      try {
        const dir = await Workspace.PickDirectoryAsync({ title: "打开项目" })
        if (!dir) return
        if (!Server.IsLive()) {
          Toast.Error("打开项目失败", "当前服务器不可用")
          return
        }
        const result = await Server.RequestAsync(
          "GET",
          "/api/location?location%5Bdirectory%5D=" + Server.EncodeUri(dir),
          undefined,
          { server: server || undefined },
        )
        if (!result || !result.ok) {
          const body = result && result.json
          const reason =
            (result && result.error) ||
            (body && (body.message || body.error || body.info)) ||
            (result ? "HTTP " + result.status : "服务器未响应")
          Toast.Error("打开项目失败", String(reason))
          return
        }
        const info = result.json && (result.json.data || result.json)
        const project = (info && info.project) || {}
        const displayDir = project.directory || (info && info.directory) || dir
        const key = L.normalizeDir(project.canonical || displayDir)
        if (!key) {
          Toast.Error("打开项目失败", "无法识别项目路径")
          return
        }
        const doc = L.rememberOpenedProject(getDoc(), key)
        commit(doc)
        refreshCatalog()
        const group = L.groupOf(doc, key)
        homeTab = group ? group.id : "ungrouped"
        homeProjectKey = key
        changed.Fire()
        let route = null
        try {
          route = App.Route()
        } catch (error) {
          route = null
        }
        if (!route || route.kind !== "home") {
          try {
            Commands.Run("home")
          } catch (error) {
            // Navigation is best-effort; the project selection is kept for Home.
          }
        }
        Toast.Success("已打开项目", L.basename(displayDir))
      } catch (error) {
        try {
          Toast.Error("打开项目失败", String((error && error.message) || error))
        } catch (toastError) {
          // Ignore toast failures.
        }
      } finally {
        openingProject = false
      }
    })
  }

  function openProjectFromManager(projectKey) {
    const nextDoc = L.rememberOpenedProject(getDoc(), projectKey)
    commit(nextDoc)
    const group = L.groupOf(nextDoc, projectKey)
    Dialog.Close()
    homeTab = group ? group.id : "ungrouped"
    homeProjectKey = projectKey
    changed.Fire()
    let route = null
    try {
      route = App.Route()
    } catch (error) {
      route = null
    }
    if (!route || route.kind !== "home") {
      try {
        Commands.Run("home")
      } catch (error) {
        // Navigation is best-effort; the project selection is kept for Home.
      }
    }
  }

  function startNewGroup() {
    const doc = getDoc()
    dialog.view = "new"
    dialog.renameId = ""
    dialog.renameText = ""
    dialog.confirmDeleteId = ""
    dialog.newColor = L.nextGroupColor(doc)
    const name = L.defaultNewGroupName(doc)
    newNameEditor.SetText(name)
    dialog.newName = name
    dialog.search = ""
    if (searchEditor.Text() !== "") searchEditor.SetText("")
    changed.Fire()
    focusEditor(newNameEditor)
  }

  function createGroupFromEditor() {
    const doc = getDoc()
    const name = newNameEditor.Text().trim() || L.defaultNewGroupName(doc)
    const result = L.createGroup(doc, name, dialog.newColor)
    commit(result.doc)
    dialog.view = result.id
    dialog.renameId = ""
    dialog.confirmDeleteId = ""
    dialog.search = ""
    if (searchEditor.Text() !== "") searchEditor.SetText("")
    changed.Fire()
    focusSearchRetry()
  }

  function startRename(groupId) {
    const group = getDoc().groups.find((item) => item.id === groupId)
    if (!group) return
    dialog.renameId = groupId
    dialog.renameText = group.name
    dialog.confirmDeleteId = ""
    renameEditor.SetText(group.name)
    changed.Fire()
    focusEditor(renameEditor)
  }

  function saveRename() {
    if (!dialog.renameId) return
    const name = renameEditor.Text().trim()
    if (name) commit(L.renameGroup(getDoc(), dialog.renameId, name))
    dialog.renameId = ""
    dialog.renameText = ""
    changed.Fire()
    focusSearchRetry()
  }

  function cancelRename() {
    dialog.renameId = ""
    dialog.renameText = ""
    changed.Fire()
    focusSearchRetry()
  }

  function askDeleteGroup(groupId) {
    dialog.confirmDeleteId = groupId
    changed.Fire()
  }

  function cancelDeleteGroup() {
    dialog.confirmDeleteId = ""
    changed.Fire()
  }

  function confirmDeleteGroup(groupId) {
    const group = getDoc().groups.find((item) => item.id === groupId)
    deleteGroupNow(groupId, group ? group.name : "")
  }

  function moveGroupBy(groupId, delta) {
    commit(L.moveGroup(getDoc(), groupId, delta))
    changed.Fire()
  }

  function pickGroupColor(groupId, color) {
    commit(L.setGroupColor(getDoc(), groupId, color))
    changed.Fire()
  }

  function assignProjectTo(projectKey, groupId) {
    commit(L.assignProject(getDoc(), projectKey, groupId))
    changed.Fire()
  }

  function unassignProjectFrom(projectKey) {
    commit(L.unassignProject(getDoc(), projectKey))
    changed.Fire()
  }

  function toggleGroup(groupId) {
    commit(L.toggleGroupCollapsed(getDoc(), groupId))
    changed.Fire()
  }

  function toggleSection() {
    const doc = getDoc()
    commit(L.setSectionCollapsed(doc, !doc.sectionCollapsed))
    changed.Fire()
  }

  function toggleProject(projectKey) {
    const doc = getDoc()
    commit(L.setProjectExpanded(doc, projectKey, !doc.expandedProjects[projectKey]))
    changed.Fire()
  }

  function openDraft(project, server) {
    if (!project || project.missing || !project.directory) return
    Layout.OpenDraft({ serverKey: server || undefined, directory: project.directory })
  }

  function openSession(session, server) {
    if (!session || !session.id) return
    Tabs.Open({ server: server || undefined, sessionId: session.id })
  }

  // ---- shared pieces ------------------------------------------------------

  function projectAvatar(project, size) {
    const name = project && project.name ? String(project.name).trim() : "?"
    const letter = (Array.from(name)[0] || "?").toUpperCase()
    const color = AVATAR_COLORS[hashString((project && project.key) || name) % AVATAR_COLORS.length]
    const radius = size >= 24 ? 6 : 4
    const fallback = ui.box(
      { w: size, h: size, radius, fill: color, center: true, shrink: false },
      [ui.text(letter, { size: Math.max(9, Math.round(size * 0.48)), weight: "semibold", color: "avatar-text", noWrap: true })],
    )
    if (project && project.iconUrl) {
      return ui.image({ w: size, h: size, radius, fit: "cover", src: project.iconUrl, placeholder: "surface-3" }, fallback)
    }
    return fallback
  }

  function dot(color, help) {
    return ui.box({ w: 6, h: 6, radius: 3, fill: color, shrink: false, help })
  }

  // The host's ui.iconButton falls back to a folder glyph for many icon names in 2.7.0,
  // so build the small ghost button from ui.box + ui.icon to keep every glyph exact.
  function iconBtn(props) {
    const disabled = !!props.disabled
    return ui.box(
      {
        key: props.key,
        w: props.size || 26,
        h: props.size || 26,
        radius: 6,
        center: true,
        shrink: false,
        hover: disabled ? undefined : "surface-hover",
        press: disabled ? undefined : "surface-press",
        opacity: disabled ? 0.32 : 1,
        cursor: disabled ? "default" : "pointer",
        label: props.label,
        help: props.help || props.label,
        disabled,
        focusable: !disabled,
        role: "button",
        onPress: disabled ? undefined : props.onPress,
      },
      [ui.icon(props.icon, { size: props.iconSize || 15, color: props.color || "icon-weak" })],
    )
  }

  function emptyState(key, icon, title, description, options) {
    const opts = options || {}
    return ui.col(
      {
        key,
        w: "full",
        grow: opts.grow === undefined ? 1 : opts.grow,
        minH: opts.minH === undefined ? 100 : opts.minH,
        h: opts.h,
        center: true,
        gap: 7,
        pad: 16,
      },
      [
        ui.icon(icon, { size: 24, color: "icon-weaker" }),
        ui.text(title, { size: 14, weight: "semibold", color: "text-base", textAlign: "center" }),
        description
          ? ui.text(description, { size: 12, color: "text-weak", textAlign: "center", wrap: true, maxW: 360 })
          : null,
      ].filter(Boolean),
    )
  }

  function colorSwatches(selected, onPick, keyPrefix) {
    return ui.row(
      { gap: 7, align: "center" },
      L.COLORS.map((color) =>
        ui.box(
          {
            key: keyPrefix + color.token,
            w: 22,
            h: 22,
            radius: 11,
            fill: color.token,
            center: true,
            cursor: "pointer",
            border: selected === color.token ? "text-strong" : "border-weak",
            borderWidth: selected === color.token ? 2 : 1,
            label: "分组颜色 " + color.label,
            help: color.label,
            onPress: () => onPick(color.token),
          },
          selected === color.token ? [ui.icon("check", { size: 11, color: "icon-on-accent" })] : [],
        ),
      ),
    )
  }

  // ---- sidebar ------------------------------------------------------------

  function renderProjectBlock(project, doc, routedId, server) {
    const expanded = !!doc.expandedProjects[project.key]
    const pinned = isPinned(doc.pinnedProjects, project.key)
    const nameColor = project.missing ? "text-faint" : project.active ? "text-base" : "text-weak"
    const status = project.waiting
      ? dot("status-warning", "等待处理")
      : project.busy
        ? dot("accent", "正在运行")
        : null

    const top = ui.frame(
      {
        direction: "row",
        key: "pg-p-" + project.key,
        w: "full",
        gap: 2,
        align: "center",
        pl: 14,
        pr: 2,
        py: 3,
        radius: 6,
        hover: "surface-hover",
        hoverGroup: true,
        help: project.directory || project.key,
        onContextMenu: (event) =>
          openItemMenu(event, "project", project.key, project.name || project.key),
      },
      [
        ui.row(
          {
            key: "pg-pt-" + project.key,
            grow: 1,
            minW: 0,
            gap: 6,
            align: "center",
            onPress: () => toggleProject(project.key),
          },
          [
            projectAvatar(project, 18),
            ui.text(project.name || "未命名项目", {
              size: 12,
              weight: "medium",
              color: nameColor,
              noWrap: true,
              truncate: true,
              grow: 1,
              minW: 0,
            }),
            pinned ? ui.icon("pin", { size: 11, color: "icon-weak" }) : null,
            status,
          ].filter(Boolean),
        ),
        project.missing
          ? null
          : iconBtn({
              key: "pg-pn-" + project.key,
              icon: "plus",
              label: "在 " + (project.name || "项目") + " 中新建会话",
              help: "新建会话",
              color: "icon-weaker",
              iconSize: 14,
              onPress: () => openDraft(project, server),
            }),
      ].filter(Boolean),
    )

    if (!expanded) return top

    const children = [
      ui.row(
        {
          key: "pg-new-" + project.key,
          w: "full",
          gap: 6,
          align: "center",
          px: 6,
          py: 4,
          radius: 5,
          hover: "surface-hover",
          onPress: () => openDraft(project, server),
        },
        [
          ui.icon("plus", { size: 12, color: "accent" }),
          ui.text("新建会话", { size: 12, color: "accent", noWrap: true }),
        ],
      ),
    ]

    for (const session of sortSessions(project.sessions, doc.sessionSort, doc.pinnedSessions).slice(0, 6)) {
      const waiting = L.isWaitingSession(session)
      const busy = !!session.busy || session.status === "busy"
      const selected = routedId === session.id
      const sessionPinned = isPinned(doc.pinnedSessions, session.id)
      children.push(
        ui.frame(
          {
            direction: "row",
            key: "pg-s-" + session.id,
            w: "full",
            gap: 6,
            align: "center",
            px: 6,
            py: 4,
            radius: 5,
            selected,
            hover: selected ? undefined : "surface-hover",
            help: session.title || "未命名会话",
            onPress: () => openSession(session, server),
            onContextMenu: (event) =>
              openItemMenu(event, "session", session.id, session.title || "未命名会话", { server }),
          },
          [
            waiting ? dot("status-warning", "等待处理") : busy ? dot("accent", "正在运行") : ui.box({ w: 6, h: 6, shrink: false }),
            ui.text(session.title || "未命名会话", {
              size: 12,
              color: selected ? "text-strong" : "text-base",
              noWrap: true,
              truncate: true,
              grow: 1,
              minW: 0,
            }),
            sessionPinned ? ui.icon("pin", { size: 11, color: "icon-weak" }) : null,
          ].filter(Boolean),
        ),
      )
    }

    if (project.sessions.length === 0) {
      children.push(ui.text("暂无会话", { key: "pg-s-none-" + project.key, size: 11, color: "text-faint", px: 6, py: 2 }))
    } else if (project.sessions.length > 6) {
      children.push(
        ui.text("另有 " + (project.sessions.length - 6) + " 个会话", {
          key: "pg-s-more-" + project.key,
          size: 11,
          color: "text-faint",
          px: 6,
          py: 2,
        }),
      )
    }

    return ui.col({ key: "pg-pw-" + project.key, w: "full", gap: 0 }, [
      top,
      ui.col({ key: "pg-ps-" + project.key, w: "full", gap: 1, pl: 22, pr: 2, pb: 3 }, children),
    ])
  }

  function renderGroupBlock(group, doc, projects, routedId, server) {
    const collapsed = !!doc.collapsedGroups[group.id]
    const color = L.groupColor(group)
    const items = orderedGroupProjects(group, doc).map((key) => projects[key] || L.placeholderProject(key))
    const pinned = isPinned(doc.pinnedGroups, group.id)

    const header = ui.frame(
      {
        direction: "row",
        key: "pg-g-" + group.id,
        w: "full",
        gap: 2,
        align: "center",
        px: 4,
        py: 3,
        radius: 6,
        hover: "surface-hover",
        hoverGroup: true,
        onContextMenu: (event) => openItemMenu(event, "group", group.id, group.name),
      },
      [
        ui.row(
          {
            key: "pg-gt-" + group.id,
            grow: 1,
            minW: 0,
            gap: 6,
            align: "center",
            py: 2,
            onPress: () => toggleGroup(group.id),
          },
          [
            ui.icon(collapsed ? "chevron-right" : "chevron-down", { size: 13, color: "icon-weak" }),
            ui.box({ w: 8, h: 8, radius: 4, fill: color, shrink: false }),
            ui.text(group.name, {
              size: 12,
              weight: "semibold",
              color: "text-base",
              noWrap: true,
              truncate: true,
              grow: 1,
              minW: 0,
            }),
            pinned ? ui.icon("pin", { size: 11, color: "icon-weak" }) : null,
            ui.text(String(items.length), { size: 11, color: "text-faint" }),
          ].filter(Boolean),
        ),
        iconBtn({
          key: "pg-ga-" + group.id,
          icon: "plus",
          label: "向分组 " + group.name + " 添加项目",
          help: "添加项目",
          color: "icon-weaker",
          iconSize: 14,
          onPress: () => openManager(group.id),
        }),
      ],
    )

    if (collapsed) return ui.col({ key: "pg-gw-" + group.id, w: "full", gap: 0 }, [header])

    const rows = items.length
      ? items.map((project) => renderProjectBlock(project, doc, routedId, server))
      : [
          ui.text("暂无项目，点击右侧 + 添加", {
            key: "pg-ge-" + group.id,
            size: 11,
            color: "text-faint",
            pl: 24,
            py: 4,
            wrap: true,
          }),
        ]

    return ui.col({ key: "pg-gw-" + group.id, w: "full", gap: 0 }, [
      header,
      ui.col({ key: "pg-gl-" + group.id, w: "full", gap: 0 }, rows),
    ])
  }

  function buildSidebar(props, projects, doc, routedId, options) {
    const groups = doc.groups
    const maxH = options && options.maxH ? options.maxH : 360
    const header = ui.row(
      { key: "pg-header", w: "full", gap: 2, align: "center", px: 4, py: 1, radius: 6, hoverGroup: true },
      [
        ui.row(
          {
            key: "pg-toggle",
            grow: 1,
            minW: 0,
            gap: 6,
            align: "center",
            py: 3,
            onPress: toggleSection,
          },
          [
            ui.icon(doc.sectionCollapsed ? "chevron-right" : "chevron-down", { size: 14, color: "icon-weak" }),
            ui.text("项目分组", { size: 12, weight: "semibold", color: "text-weak", noWrap: true, truncate: true }),
            groups.length ? ui.text(String(groups.length), { size: 11, color: "text-faint" }) : null,
          ].filter(Boolean),
        ),
        iconBtn({
          key: "pg-manage",
          icon: "sliders-horizontal",
          label: "管理项目分组",
          help: "管理项目分组",
          color: "icon-weak",
          iconSize: 15,
          onPress: () => openManager(),
        }),
      ],
    )

    if (doc.sectionCollapsed) return ui.col({ key: "pg-root", w: "full", gap: 2 }, [header])

    let body
    if (!groups.length) {
      body = ui.col(
        {
          key: "pg-empty",
          w: "full",
          gap: 7,
          pad: 10,
          radius: 8,
          fill: "surface-1",
          border: "border-weak",
          borderWidth: 1,
          align: "center",
        },
        [
          ui.icon("folder-plus", { size: 20, color: "icon-weak" }),
          ui.text("还没有项目分组", { size: 12, weight: "semibold", color: "text-base" }),
          ui.text("把常用项目整理到不同分组，方便快速打开。", {
            size: 11,
            color: "text-weak",
            textAlign: "center",
            wrap: true,
          }),
          ui.button({
            key: "pg-create-first",
            text: "新建分组",
            icon: "plus",
            size: "small",
            variant: "outline",
            onPress: () => openManager("", { newGroup: true }),
          }),
        ],
      )
    } else {
      body = ui.col(
        { key: "pg-list", w: "full", gap: 5, maxH, scrollY: true, pr: 2 },
        orderedGroups(doc).map((group) => renderGroupBlock(group, doc, projects, routedId, props.server)),
      )
    }

    return ui.col({ key: "pg-root", w: "full", gap: 3 }, [header, body])
  }

  function renderSidebar(view, props) {
    if (!sidebarRenderedOnRoute) {
      sidebarRenderedOnRoute = true
      task.defer(() => changed.Fire())
    }
    const data = projectData(props.server)
    const doc = getDoc()
    const hiddenSet = new Set(doc.hiddenProjects || [])
    const visibleProjects = {}
    for (const key of Object.keys(data.projects)) {
      if (!hiddenSet.has(key)) visibleProjects[key] = data.projects[key]
    }
    const routed = Sessions.Routed()
    const routedId = routed ? routed.id : ""
    const version = [
      changed.Version(),
      docStore.Version(),
      data.catalog.generation,
      data.catalog.status,
      props.server || "",
      props.directory || "",
      data.sessions.length,
      routedId,
    ].join("|")
    return view.Memo("project-groups-sidebar", version, () => buildSidebar(props, visibleProjects, doc, routedId))
  }

  // ---- Home: three-pane project browser (groups / projects / sessions) -----------------------

  function setHomeTab(tab) {
    homeTab = tab
    homeProjectKey = ""
    changed.Fire()
  }

  function setHomeProject(key) {
    homeProjectKey = homeProjectKey === key ? "" : key
    changed.Fire()
  }

  function setSearchQuery(text) {
    const next = text || ""
    searchQuery = next
    if (homeSearchEditor.Text() !== next) homeSearchEditor.SetText(next)
    changed.Fire()
  }

  function openSearch() {
    if (searchOpening) return
    searchOpening = true
    searchQuery = ""
    if (homeSearchEditor.Text() !== "") homeSearchEditor.SetText("")
    changed.Fire()
    // Open on the next tick so the click that pressed the bar has fully finished; opening a modal
    // inside the same click can occasionally let its release reach the new backdrop and dismiss it.
    task.spawn(async () => {
      await task.wait(0.12)
      Dialog.Open("search")
      // Retry focus briefly while the modal settles. Stop as soon as the user has typed, so a
      // late focus never selects/clears an in-progress query.
      for (const delay of [0.08, 0.16, 0.24, 0.24]) {
        await task.wait(delay)
        try {
          if (!homeSearchEditor.Text()) {
            homeSearchEditor.Focus()
            homeSearchEditor.SelectAll()
          }
        } catch (error) {
          // Focus is best-effort; the dialog is still usable.
        }
      }
      searchOpening = false
    })
  }

  function chooseSearchProject(project) {
    if (!project) return
    Dialog.Close()
    homeTab = "all"
    homeProjectKey = project.key
    searchQuery = ""
    if (homeSearchEditor.Text() !== "") homeSearchEditor.SetText("")
    changed.Fire()
  }

  function chooseSearchSession(session, server) {
    if (!session) return
    Dialog.Close()
    openSession(session, server)
  }

  function moveProjectBy(groupId, projectKey, delta) {
    commit(L.moveProjectInGroup(getDoc(), groupId, projectKey, delta))
    changed.Fire()
  }

  function setGroupSortMode(sort) {
    commit(L.setGroupSort(getDoc(), sort))
    changed.Fire()
  }

  function setProjectSortMode(sort) {
    commit(L.setProjectSort(getDoc(), sort))
    changed.Fire()
  }

  function setSessionSortMode(sort) {
    commit(L.setSessionSort(getDoc(), sort))
    changed.Fire()
  }

  function isPinned(list, id) {
    return Array.isArray(list) && list.includes(id)
  }

  function togglePin(kind, id, title) {
    const doc = getDoc()
    let next
    let wasPinned = false
    if (kind === "group") {
      wasPinned = isPinned(doc.pinnedGroups, id)
      next = L.togglePinnedGroup(doc, id)
    } else if (kind === "project") {
      wasPinned = isPinned(doc.pinnedProjects, id)
      next = L.togglePinnedProject(doc, id)
    } else {
      wasPinned = isPinned(doc.pinnedSessions, id)
      next = L.togglePinnedSession(doc, id)
    }
    commit(next)
    changed.Fire()
    try {
      const noun = kind === "group" ? "分组" : kind === "project" ? "项目" : "会话"
      const action = wasPinned ? "已取消置顶" : "已置顶"
      Toast.Info(action + noun, title || "")
    } catch (error) {
      // Toasts are optional feedback; pinning already succeeded.
    }
  }

  let deleteDialogOpen = false

  function finishAddProject() {
    const group = getDoc().groups.find((item) => item.id === dialog.addGroupId)
    const count = addProjectCount
    dialog.addGroupId = ""
    dialog.search = ""
    addProjectCount = 0
    if (searchEditor.Text() !== "") searchEditor.SetText("")
    changed.Fire()
    if (count > 0 && group) {
      try {
        Toast.Success("已添加到分组", count + " 个项目已加入“" + group.name + "”")
      } catch (error) {
        // Toast feedback is optional.
      }
    }
  }

  function openAddProject(groupId) {
    const doc = getDoc()
    if (!doc.groups.some((group) => group.id === groupId)) return
    dialog.addGroupId = groupId
    dialog.search = ""
    addProjectCount = 0
    if (searchEditor.Text() !== "") searchEditor.SetText("")
    changed.Fire()
    Dialog.Open("add-project")
    refreshCatalog()
    focusSearchRetry()
  }

  function closeAddProject() {
    finishAddProject()
    Dialog.Close()
  }

  function dismissAddProject() {
    if (!dialog.addGroupId) return
    finishAddProject()
  }

  function addProjectToGroupFromDialog(projectKey, groupId) {
    const doc = getDoc()
    const group = doc.groups.find((item) => item.id === groupId)
    if (!group) return
    commit(L.assignProject(doc, projectKey, groupId))
    addProjectCount += 1
    changed.Fire()
    task.spawn(async () => {
      await task.wait(0.05)
      try {
        searchEditor.Focus()
      } catch (error) {
        // Focus is best-effort.
      }
    })
  }

  function itemNoun(kind) {
    return kind === "group" ? "分组" : kind === "project" ? "项目" : "会话"
  }

  function itemDeleteLabel(kind) {
    return kind === "session" ? "删除对话" : "删除" + itemNoun(kind)
  }

  function openItemMenu(event, kind, id, title, options) {
    const doc = getDoc()
    const list =
      kind === "group" ? doc.pinnedGroups : kind === "project" ? doc.pinnedProjects : doc.pinnedSessions
    const pinned = isPinned(list, id)
    const noun = itemNoun(kind)
    const x = event && typeof event.x === "number" ? event.x : 0
    const y = event && typeof event.y === "number" ? event.y : 0
    task.spawn(async () => {
      try {
        const items = []
        if (kind === "group") {
          items.push({ id: "add-project", title: "添加项目", icon: "plus" })
          items.push({ kind: "separator" })
        }
        items.push(
          {
            id: "toggle-pin",
            title: pinned ? "取消置顶" : "置顶" + noun,
            icon: "pin",
            checked: pinned,
          },
          { kind: "separator" },
          {
            id: "delete",
            title: itemDeleteLabel(kind),
            icon: "trash-2",
            danger: true,
          },
        )
        const picked = await Menu.OpenAsync({ x, y, items })
        if (picked === "add-project") openAddProject(id)
        else if (picked === "toggle-pin") togglePin(kind, id, title)
        else if (picked === "delete") openDeleteConfirm(kind, id, title, options)
      } catch (error) {
        // Context menu is best-effort; ignore host menu failures.
      }
    })
  }

  function openDeleteConfirm(kind, id, title, options) {
    if (deleteDialogOpen) return
    const label =
      title || (kind === "group" ? "未命名分组" : kind === "project" ? "未命名项目" : "未命名对话")
    const opts = options || {}
    const spec =
      kind === "group"
        ? {
            title: "删除分组",
            body: "确定删除分组“" + label + "”吗？分组内的项目不会被删除，会变为未分组。",
            confirmLabel: "删除",
            cancelLabel: "取消",
            destructive: true,
          }
        : kind === "project"
          ? {
              title: "删除项目",
              body:
                "确定从项目列表删除“" +
                label +
                "”吗？不会删除本地文件和对话；可在“项目分组管理 → 已删除”中恢复。",
              confirmLabel: "删除",
              cancelLabel: "取消",
              destructive: true,
            }
          : {
              title: "删除对话",
              body: "确定删除对话“" + label + "”吗？该对话及其子对话会被永久删除，且无法恢复。",
              confirmLabel: "删除",
              cancelLabel: "取消",
              destructive: true,
            }
    task.spawn(async () => {
      if (deleteDialogOpen) return
      deleteDialogOpen = true
      let confirmed = false
      try {
        confirmed = await Dialog.ConfirmAsync(spec)
      } catch (error) {
        confirmed = false
      } finally {
        deleteDialogOpen = false
      }
      if (!confirmed) return
      if (kind === "group") deleteGroupNow(id, label)
      else if (kind === "project") deleteProjectNow(id, label)
      else deleteSessionNow(id, label, opts.server)
    })
  }

  function deleteGroupNow(groupId, name) {
    const doc = getDoc()
    if (!doc.groups.some((group) => group.id === groupId)) return
    const next = L.deleteGroup(doc, groupId)
    commit(next)
    dialog.confirmDeleteId = ""
    if (dialog.view === groupId) {
      dialog.view = next.groups.length ? "all" : "ungrouped"
      dialog.search = ""
      if (searchEditor.Text() !== "") searchEditor.SetText("")
    }
    if (homeTab === groupId) {
      homeTab = "all"
      homeProjectKey = ""
    }
    changed.Fire()
    try {
      Toast.Success("已删除分组", name || "")
    } catch (error) {
      // Toast feedback is optional.
    }
  }

  function deleteProjectNow(projectKey, name) {
    const doc = getDoc()
    commit(L.hideProject(doc, projectKey))
    if (homeProjectKey === projectKey) homeProjectKey = ""
    changed.Fire()
    try {
      Toast.Success("已删除项目", name || "")
    } catch (error) {
      // Toast feedback is optional.
    }
  }

  async function deleteSessionNow(sessionId, title, serverKey) {
    try {
      if (!Server.IsLive()) {
        Toast.Error("删除对话失败", "当前服务器不可用")
        return
      }
      const result = await Server.RequestAsync(
        "DELETE",
        "/api/session/" + Server.EncodeUri(sessionId),
        null,
        { server: serverKey || undefined },
      )
      if (!result || !result.ok) {
        const body = result && result.json
        const reason =
          (result && result.error) ||
          (body && (body.message || body.error || body.info)) ||
          (result ? "HTTP " + result.status : "服务器未响应")
        Toast.Error("删除对话失败", String(reason))
        return
      }
      commit(L.forgetSession(getDoc(), sessionId))
      changed.Fire()
      Toast.Success("已删除对话", title || "")
    } catch (error) {
      try {
        Toast.Error("删除对话失败", String((error && error.message) || error))
      } catch (toastError) {
        // Ignore toast failures.
      }
    }
  }

  function restoreHiddenProject(projectKey, name) {
    const doc = getDoc()
    if (!doc.hiddenProjects.includes(projectKey)) return
    commit(L.restoreProject(doc, projectKey))
    changed.Fire()
    try {
      Toast.Success("已恢复项目", name || "")
    } catch (error) {
      // Toast feedback is optional.
    }
  }

  function groupPeerPosition(doc, groupId) {
    const pinned = isPinned(doc.pinnedGroups, groupId)
    const peers = doc.groups.filter((group) => isPinned(doc.pinnedGroups, group.id) === pinned)
    return { index: peers.findIndex((group) => group.id === groupId), total: peers.length }
  }

  function orderedGroups(doc) {
    const pinned = new Set(doc.pinnedGroups)
    const partition = (flag) => {
      const list = doc.groups.filter((group) => pinned.has(group.id) === flag)
      if (doc.groupSort === "name") list.sort((a, b) => String(a.name).localeCompare(String(b.name)))
      else if (doc.groupSort === "count") {
        list.sort((a, b) => b.projectKeys.length - a.projectKeys.length || String(a.name).localeCompare(String(b.name)))
      }
      return list
    }
    return partition(true).concat(partition(false))
  }

  function orderedGroupProjects(group, doc) {
    const pinned = new Set(doc.pinnedProjects)
    return group.projectKeys
      .filter((key) => pinned.has(key))
      .concat(group.projectKeys.filter((key) => !pinned.has(key)))
  }

  function homeFooterRow(key, icon, label, onPress) {
    return ui.row(
      { key, w: "full", h: 28, gap: 8, align: "center", px: 6, radius: 6, hover: "surface-hover", onPress },
      [
        ui.icon(icon, { size: 16, color: "icon-weak" }),
        ui.text(label, { size: 13, color: "text-weak", grow: 1, minW: 0, noWrap: true, truncate: true }),
      ],
    )
  }

  function homeEmpty(key, icon, title, description, options) {
    const opts = options || {}
    return ui.col(
      {
        key,
        w: "full",
        grow: opts.grow === undefined ? 1 : opts.grow,
        minH: opts.minH === undefined ? 140 : opts.minH,
        center: true,
        gap: 8,
        pad: 18,
      },
      [
        ui.icon(icon, { size: 24, color: "icon-weaker" }),
        ui.text(title, { size: 14, weight: "semibold", color: "text-base", textAlign: "center" }),
        ui.text(description, { size: 12, color: "text-weak", textAlign: "center", wrap: true, maxW: 300 }),
        opts.action || null,
      ].filter(Boolean),
    )
  }

  function sortGroupEntries(entries, mode, pinnedGroups) {
    const fixed = entries.filter((entry) => entry.kind !== "group")
    const pinnedSet = new Set(pinnedGroups || [])
    const pinned = entries.filter((entry) => entry.kind === "group" && pinnedSet.has(entry.id))
    const rest = entries.filter((entry) => entry.kind === "group" && !pinnedSet.has(entry.id))
    const sortPart = (groups) => {
      if (mode === "name") groups.sort((a, b) => String(a.name).localeCompare(String(b.name)))
      else if (mode === "count") groups.sort((a, b) => b.count - a.count || String(a.name).localeCompare(String(b.name)))
      return groups
    }
    return fixed.concat(sortPart(pinned), sortPart(rest))
  }

  function sortProjectList(list, mode, manualOrder, pinnedProjects) {
    const pinnedSet = new Set(pinnedProjects || [])
    const pinned = list.filter((project) => pinnedSet.has(project.key))
    const rest = list.filter((project) => !pinnedSet.has(project.key))
    const sortPart = (items) => {
      if (mode === "manual" && Array.isArray(manualOrder)) {
        const order = {}
        for (let i = 0; i < manualOrder.length; i++) order[manualOrder[i]] = i
        return items.slice().sort((a, b) => {
          const ai = order[a.key] === undefined ? 1e9 : order[a.key]
          const bi = order[b.key] === undefined ? 1e9 : order[b.key]
          return ai - bi
        })
      }
      if (mode === "name") {
        return items.slice().sort((a, b) => String(a.name).localeCompare(String(b.name)))
      }
      if (mode === "sessions") {
        return items
          .slice()
          .sort((a, b) => (b.sessionCount || 0) - (a.sessionCount || 0) || String(a.name).localeCompare(String(b.name)))
      }
      return items.slice().sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1
        if ((b.lastActive || 0) !== (a.lastActive || 0)) return (b.lastActive || 0) - (a.lastActive || 0)
        return String(a.name).localeCompare(String(b.name))
      })
    }
    return sortPart(pinned).concat(sortPart(rest))
  }

  function sortSessions(list, mode, pinnedSessions) {
    const pinnedSet = new Set(pinnedSessions || [])
    const pinned = list.filter((session) => pinnedSet.has(session.id))
    const rest = list.filter((session) => !pinnedSet.has(session.id))
    const sortPart = (items) => {
      if (mode === "title") {
        return items.slice().sort((a, b) => String(a.title || "未命名会话").localeCompare(String(b.title || "未命名会话")))
      }
      const direction = mode === "oldest" ? 1 : -1
      return items.slice().sort((a, b) => {
        const at = a.updated || a.created || 0
        const bt = b.updated || b.created || 0
        return (at - bt) * direction
      })
    }
    return sortPart(pinned).concat(sortPart(rest))
  }

  function homeGroupRow(entry, selected, doc, options) {
    const showArrows = entry.kind === "group" && selected && doc.groupSort === "manual"
    const pinned = entry.kind === "group" && isPinned(doc.pinnedGroups, entry.id)
    const opts = options || {}
    return ui.frame(
      {
        direction: "row",
        key: "hp-g-" + entry.id,
        w: "full",
        h: 34,
        gap: 2,
        align: "center",
        px: 4,
        radius: 6,
        selected,
        hover: selected ? undefined : "surface-hover",
        hoverGroup: true,
        help: entry.name,
        onContextMenu:
          entry.kind === "group" ? (event) => openItemMenu(event, "group", entry.id, entry.name) : undefined,
      },
      [
        ui.row(
          {
            key: "hp-gt-" + entry.id,
            grow: 1,
            minW: 0,
            h: "full",
            gap: 7,
            align: "center",
            onPress: () => setHomeTab(entry.tab),
          },
          [
            entry.colorToken
              ? ui.box({ w: 8, h: 8, radius: 4, fill: entry.colorToken, shrink: false })
              : ui.icon(entry.icon, { size: 15, color: selected ? "icon-strong" : "icon-weak" }),
            ui.text(entry.name, {
              size: 13,
              weight: selected ? "semibold" : "regular",
              color: selected ? "text-strong" : "text-base",
              noWrap: true,
              truncate: true,
              grow: 1,
              minW: 0,
            }),
            pinned ? ui.icon("pin", { size: 12, color: "icon-weak" }) : null,
            ui.text(String(entry.count), { size: 11, color: "text-faint", noWrap: true }),
          ].filter(Boolean),
        ),
        showArrows
          ? iconBtn({
              key: "hp-g-up-" + entry.id,
              icon: "arrow-up",
              label: "上移分组 " + entry.name,
              help: "上移分组",
              color: "icon-weak",
              iconSize: 13,
              size: 22,
              disabled: opts.index <= 0,
              onPress: () => moveGroupBy(entry.id, -1),
            })
          : null,
        showArrows
          ? iconBtn({
              key: "hp-g-down-" + entry.id,
              icon: "arrow-down",
              label: "下移分组 " + entry.name,
              help: "下移分组",
              color: "icon-weak",
              iconSize: 13,
              size: 22,
              disabled: opts.index >= opts.total - 1,
              onPress: () => moveGroupBy(entry.id, 1),
            })
          : null,
      ].filter(Boolean),
    )
  }

  function homeProjectRow(project, selected, server, options) {
    const opts = options || {}
    const status = project.waiting
      ? dot("status-warning", "等待处理")
      : project.busy
        ? dot("accent", "正在运行")
        : null

    return ui.frame(
      {
        direction: "row",
        key: "hp-p-" + project.key,
        w: "full",
        h: 34,
        gap: 2,
        align: "center",
        px: 4,
        radius: 6,
        selected,
        hover: selected ? undefined : "surface-hover",
        hoverGroup: true,
        help: project.directory || project.key,
        onContextMenu: opts.onContextMenu,
      },
      [
        ui.row(
          {
            key: "hp-pt-" + project.key,
            grow: 1,
            minW: 0,
            h: "full",
            gap: 7,
            align: "center",
            onPress: () => setHomeProject(project.key),
          },
          [
            projectAvatar(project, 20),
            ui.text(project.name || "未命名项目", {
              size: 13,
              weight: selected ? "medium" : "regular",
              color: project.missing ? "text-faint" : selected ? "text-strong" : "text-base",
              noWrap: true,
              truncate: true,
              grow: 1,
              minW: 0,
            }),
            opts.pinned ? ui.icon("pin", { size: 12, color: "icon-weak" }) : null,
            status,
          ].filter(Boolean),
        ),
        opts.manual && selected
          ? iconBtn({
              key: "hp-proj-up-" + project.key,
              icon: "arrow-up",
              label: "上移项目 " + (project.name || ""),
              help: "上移项目",
              color: "icon-weak",
              iconSize: 13,
              size: 22,
              disabled: !opts.canUp,
              onPress: opts.onUp,
            })
          : null,
        opts.manual && selected
          ? iconBtn({
              key: "hp-proj-down-" + project.key,
              icon: "arrow-down",
              label: "下移项目 " + (project.name || ""),
              help: "下移项目",
              color: "icon-weak",
              iconSize: 13,
              size: 22,
              disabled: !opts.canDown,
              onPress: opts.onDown,
            })
          : null,
        project.missing
          ? null
          : iconBtn({
              key: "hp-new-" + project.key,
              icon: "plus",
              label: "在 " + (project.name || "项目") + " 中新建会话",
              help: "新建会话",
              color: "icon-weaker",
              iconSize: 14,
              size: 24,
              onPress: () => openDraft(project, server),
            }),
      ].filter(Boolean),
    )
  }

  function sortSessionEntries(entries, mode, pinnedSessions) {
    const order = {}
    sortSessions(
      entries.map((entry) => entry.session),
      mode,
      pinnedSessions,
    ).forEach((session, index) => {
      order[session.id] = index
    })
    return entries.slice().sort((a, b) => (order[a.session.id] || 0) - (order[b.session.id] || 0))
  }

  function homeSessionRow(session, active, server, projectLabel, showProject, options) {
    const opts = options || {}
    const waiting = L.isWaitingSession(session)
    const busy = !!session.busy || session.status === "busy"
    const title = ui.text(session.title || "未命名会话", {
      size: 13,
      color: active ? "text-strong" : "text-base",
      noWrap: true,
      truncate: true,
      grow: 1,
      minW: 0,
    })
    return ui.frame(
      {
        direction: "row",
        key: "hp-s-" + session.id,
        w: "full",
        h: showProject ? 46 : 34,
        gap: 8,
        align: "center",
        px: 8,
        radius: 6,
        selected: active,
        hover: active ? undefined : "surface-hover",
        help: (projectLabel ? projectLabel + " · " : "") + (session.title || "未命名会话"),
        onPress: () => openSession(session, server),
        onContextMenu: opts.onContextMenu,
      },
      [
        waiting ? dot("status-warning", "等待处理") : busy ? dot("accent", "正在运行") : ui.box({ w: 6, h: 6, shrink: false }),
        showProject && projectLabel
          ? ui.col({ grow: 1, minW: 0, gap: 1 }, [
              title,
              ui.text(projectLabel, { size: 11, color: "text-weak", noWrap: true, truncate: true }),
            ])
          : title,
        opts.pinned ? ui.icon("pin", { size: 12, color: "icon-weak" }) : null,
      ].filter(Boolean),
    )
  }

  function buildHomeOverlay(props, projects, doc, routedId, server, width, height) {
    const hiddenSet = new Set(doc.hiddenProjects || [])
    const allProjects = L.sortedProjects(projects).filter((project) => !hiddenSet.has(project.key))
    // Match the native Home projects column: active projects, projects opened explicitly,
    // plus any project already placed in a group (even if it has no recent session).
    const base = L.homeBaseProjects(projects, doc)
    const ungrouped = base.filter((project) => !L.groupOf(doc, project.key))
    const effectiveTab =
      homeTab === "all" || homeTab === "ungrouped" || doc.groups.some((group) => group.id === homeTab)
        ? homeTab
        : "all"
    const activeGroup = effectiveTab !== "all" && effectiveTab !== "ungrouped"
      ? doc.groups.find((group) => group.id === effectiveTab) || null
      : null

    // Left: group navigation ------------------------------------------------------------------
    const rawGroups = [
      { kind: "all", tab: "all", id: "all", name: "全部", icon: "layers", count: base.length, colorToken: "" },
      { kind: "ungrouped", tab: "ungrouped", id: "ungrouped", name: "未分组", icon: "folder", count: ungrouped.length, colorToken: "" },
    ]
    for (const group of doc.groups) {
      rawGroups.push({
        kind: "group",
        tab: group.id,
        id: group.id,
        name: group.name,
        icon: "folder",
        count: group.projectKeys.length,
        colorToken: L.groupColor(group),
        pinned: isPinned(doc.pinnedGroups, group.id),
      })
    }
    const groupEntries = sortGroupEntries(rawGroups, doc.groupSort, doc.pinnedGroups)

    const leftHeader = ui.row({ key: "hp-header", w: "full", h: 28, gap: 2, align: "center", pl: 6, pr: 8 }, [
      ui.text("项目", { size: 13, weight: "semibold", color: "text-weak", grow: 1, noWrap: true }),
      iconBtn({
        key: "hp-add-project",
        icon: "folder-plus",
        label: "打开项目…",
        help: "打开项目（加入项目列表，不新建会话）",
        color: "icon-weak",
        iconSize: 16,
        onPress: openProjectFolder,
      }),
      iconBtn({
        key: "hp-manage",
        icon: "sliders-horizontal",
        label: "管理项目分组",
        help: "管理项目分组",
        color: "icon-weak",
        iconSize: 16,
        onPress: () => openManager(),
      }),
    ])

    const groupSortRow = ui.row({ key: "hp-group-sort-row", w: "full", gap: 6, align: "center", px: 4 }, [
      ui.text("分组排序", { size: 11, color: "text-faint", grow: 1, noWrap: true }),
      ui.select({
        key: "hp-group-sort",
        value: doc.groupSort,
        options: [
          { value: "manual", label: "手动排序" },
          { value: "name", label: "名称" },
          { value: "count", label: "项目数" },
        ],
        w: 108,
        onChange: (event) => setGroupSortMode(event.value || "manual"),
      }),
    ])

    const groupRows = groupEntries.map((entry) => {
      const pos = entry.kind === "group" ? groupPeerPosition(doc, entry.id) : { index: 0, total: 0 }
      return homeGroupRow(entry, effectiveTab === entry.tab, doc, { index: pos.index, total: pos.total })
    })
    const groupList = ui.col({ key: "hp-groups-list", w: "full", gap: 2, grow: 1, minH: 0, scrollY: true, pr: 2, pt: 2 }, groupRows)

    const footer = ui.col({ key: "hp-footer", w: "full", gap: 1, px: 2, pt: 4 }, [
      homeFooterRow("hp-footer-automations", "clock", "自动化", () => {
        if (!Commands.Run("automations.open")) Commands.Run("automations.toggle")
      }),
      homeFooterRow("hp-footer-settings", "settings", "设置", () => Commands.Run("settings")),
      homeFooterRow("hp-footer-help", "help", "帮助", () => System.OpenExternal("https://opencode.ai/desktop-feedback")),
    ])

    const leftCol = ui.col({ key: "hp-left", w: 256, h: "full", shrink: false, gap: 8, pt: 56, pb: 0 }, [
      leftHeader,
      groupSortRow,
      groupList,
      footer,
    ])

    // Middle: all projects in the selected group ----------------------------------------------
    let scopeProjects
    if (effectiveTab === "all") scopeProjects = base
    else if (effectiveTab === "ungrouped") scopeProjects = ungrouped
    else if (activeGroup)
      scopeProjects = activeGroup.projectKeys
        .filter((key) => !hiddenSet.has(key))
        .map((key) => projects[key] || L.placeholderProject(key))
    else scopeProjects = []

    const canManualProjects = !!activeGroup
    const effectiveProjectSort = doc.projectSort === "manual" && !canManualProjects ? "recent" : doc.projectSort
    const visibleProjects = sortProjectList(
      scopeProjects.slice(),
      effectiveProjectSort,
      activeGroup ? activeGroup.projectKeys : null,
      doc.pinnedProjects,
    )

    const selectedProject =
      homeProjectKey && !hiddenSet.has(homeProjectKey) ? projects[homeProjectKey] || null : null
    const projectSortOptions = []
    if (canManualProjects) projectSortOptions.push({ value: "manual", label: "手动排序" })
    projectSortOptions.push(
      { value: "recent", label: "最近活跃" },
      { value: "name", label: "名称" },
      { value: "sessions", label: "会话数" },
    )

    const scopeLabel =
      effectiveTab === "all"
        ? "范围：全部"
        : effectiveTab === "ungrouped"
          ? "范围：未分组"
          : "分组：" + (activeGroup ? activeGroup.name : "")

    const middleHeader = ui.col({ key: "hp-middle-header", w: "full", gap: 6, pb: 2 }, [
      ui.row({ w: "full", gap: 6, align: "center" }, [
        ui.text("所有项目", { size: 14, weight: "semibold", color: "text-strong", grow: 1, minW: 0, noWrap: true }),
        ui.badge({ text: String(visibleProjects.length), variant: "subtle" }),
        activeGroup
          ? ui.button({
              key: "hp-add-project-to-group",
              text: "添加项目",
              icon: "plus",
              size: "small",
              variant: "outline",
              onPress: () => openAddProject(activeGroup.id),
            })
          : null,
      ].filter(Boolean)),
      ui.row({ w: "full", gap: 6, align: "center" }, [
        ui.text(scopeLabel, { size: 11, color: "text-weak", grow: 1, minW: 0, noWrap: true, truncate: true }),
        ui.text("排序", { size: 11, color: "text-faint", noWrap: true }),
        ui.select({
          key: "hp-project-sort",
          value: effectiveProjectSort,
          options: projectSortOptions,
          w: 108,
          onChange: (event) => setProjectSortMode(event.value || "recent"),
        }),
      ]),
    ])

    const manualOrder = activeGroup ? activeGroup.projectKeys : []
    const pinnedProjectSet = new Set(doc.pinnedProjects)
    const projectRows = visibleProjects.map((project) => {
      const pinned = pinnedProjectSet.has(project.key)
      const peers = manualOrder.filter((key) => pinnedProjectSet.has(key) === pinned)
      const index = peers.indexOf(project.key)
      return homeProjectRow(project, homeProjectKey === project.key, server, {
        manual: canManualProjects && effectiveProjectSort === "manual",
        canUp: index > 0,
        canDown: index >= 0 && index < peers.length - 1,
        onUp: () => moveProjectBy(activeGroup.id, project.key, -1),
        onDown: () => moveProjectBy(activeGroup.id, project.key, 1),
        pinned,
        onContextMenu: (event) =>
          openItemMenu(event, "project", project.key, project.name || project.key),
      })
    })

    const middleList = projectRows.length
      ? ui.col({ key: "hp-projects-list", w: "full", gap: 2, grow: 1, minH: 0, scrollY: true, pr: 2, pt: 2 }, projectRows)
      : activeGroup
        ? homeEmpty(
            "hp-empty-projects",
            "folder-plus",
            "这个分组还没有项目",
            "点击下方“添加项目”，搜索并选择要加入这个分组的项目。",
            {
              grow: 1,
              action: ui.button({
                key: "hp-empty-add-project",
                text: "添加项目",
                icon: "plus",
                size: "small",
                variant: "primary",
                onPress: () => openAddProject(activeGroup.id),
              }),
            },
          )
        : homeEmpty(
            "hp-empty-projects",
            "folder-plus",
            "还没有项目",
            "打开一个项目后，它会出现在这里。",
            { grow: 1 },
          )

    const middleCol = ui.col({ key: "hp-middle", w: 300, h: "full", shrink: false, gap: 8, pr: 12 }, [
      middleHeader,
      middleList,
    ])

    // Right: every session of the selected project ---------------------------------------------
    let rightInner
    if (!selectedProject) {
      rightInner = homeEmpty(
        "hp-sessions-empty",
        "layers",
        "选择项目的所有对话",
        "在中间选择一个项目，这里会列出它的全部会话；点击顶部搜索框可搜索全部项目与对话。",
        { grow: 1 },
      )
    } else {
      const sessions = sortSessions(selectedProject.sessions.slice(), doc.sessionSort, doc.pinnedSessions)
      const rightHeader = ui.col({ key: "hp-right-header", w: "full", gap: 6, pb: 2 }, [
        ui.row({ w: "full", gap: 8, align: "center" }, [
          projectAvatar(selectedProject, 24),
          ui.col({ grow: 1, minW: 0, gap: 1 }, [
            ui.text(selectedProject.name || "未命名项目", {
              size: 14,
              weight: "semibold",
              color: "text-strong",
              noWrap: true,
              truncate: true,
            }),
            ui.text(selectedProject.directory || selectedProject.key, {
              size: 11,
              color: "text-weak",
              noWrap: true,
              truncate: true,
            }),
          ]),
          ui.badge({ text: String(sessions.length), variant: "subtle" }),
        ]),
        ui.row({ w: "full", gap: 6, align: "center" }, [
          ui.text("排序", { size: 11, color: "text-faint", noWrap: true }),
          ui.select({
            key: "hp-session-sort",
            value: doc.sessionSort,
            options: [
              { value: "recent", label: "最近更新" },
              { value: "oldest", label: "最早" },
              { value: "title", label: "标题" },
            ],
            w: 104,
            onChange: (event) => setSessionSortMode(event.value || "recent"),
          }),
          ui.box({ grow: 1 }),
          ui.button({
            key: "hp-session-new",
            text: "新建会话",
            icon: "plus",
            size: "small",
            variant: "outline",
            onPress: () => openDraft(selectedProject, server),
          }),
        ]),
      ])

      const sessionRows = sessions.map((session) =>
        homeSessionRow(session, routedId === session.id, server, "", false, {
          pinned: isPinned(doc.pinnedSessions, session.id),
          onContextMenu: (event) =>
            openItemMenu(event, "session", session.id, session.title || "未命名会话", { server }),
        }),
      )
      const sessionList = sessionRows.length
        ? ui.col({ key: "hp-sessions-list", w: "full", gap: 2, grow: 1, minH: 0, scrollY: true, pr: 2, pt: 2 }, sessionRows)
        : homeEmpty(
            "hp-sessions-none",
            "layers",
            "这个项目还没有会话",
            "点击“新建会话”开始对话。",
            { grow: 1 },
          )

      rightInner = ui.col({ key: "hp-right-inner", w: "full", grow: 1, minH: 0, gap: 8 }, [rightHeader, sessionList])
    }

    const searchRow = ui.row(
      {
        key: "hp-search-open",
        w: "full",
        h: 36,
        gap: 8,
        align: "center",
        px: 10,
        radius: 8,
        fill: "surface-1",
        border: "border-weak",
        borderWidth: 1,
        hover: "surface-hover",
        cursor: "pointer",
        label: "搜索项目或对话",
        help: "搜索项目或对话",
        onPress: () => openSearch(),
      },
      [
        ui.icon("search", { size: 16, color: "icon-weak" }),
        ui.text("搜索项目或对话…", { size: 13, color: "text-weak", grow: 1, minW: 0, noWrap: true, truncate: true }),
      ],
    )

    const rightArea = ui.col({ key: "hp-right-area", w: 720, h: "full", shrink: false, gap: 12, pt: 48 }, [
      searchRow,
      ui.row({ key: "hp-columns", w: "full", grow: 1, minH: 0, gap: 0 }, [
        middleCol,
        ui.divider({ vertical: true, h: "full" }),
        ui.col({ key: "hp-right-col", grow: 1, minW: 0, h: "full", gap: 8, pl: 12 }, [rightInner]),
      ]),
    ])

    const panelH = Math.max(420, height - 53)
    const left = Math.max(16, Math.round((width - 1056) / 2) + 24)

    return ui.col(
      {
        key: "hp-panel",
        w: 1008,
        h: panelH,
        pin: { left, top: 45 },
        fill: "bg-base",
        pb: 22,
        gap: 0,
        onPress: () => {},
      },
      [ui.row({ key: "hp-layout", w: "full", grow: 1, minH: 0, gap: 32 }, [leftCol, rightArea])],
    )
  }

  function renderHomeOverlay(view, props) {
    const route = App.Route()
    const width = Number(props.width) || 0
    const height = Number(props.height) || 0
    if (!route || route.kind !== "home" || width < 1024 || sidebarRenderedOnRoute) return null
    const server = props.server || currentServerKey()
    const data = projectData(server)
    const doc = getDoc()
    const routed = Sessions.Routed()
    const routedId = routed ? routed.id : ""
    const version = [
      changed.Version(),
      docStore.Version(),
      data.catalog.generation,
      data.catalog.status,
      server || "",
      props.directory || "",
      data.sessions.length,
      routedId,
      homeTab,
      homeProjectKey,
      sidebarRenderedOnRoute ? 1 : 0,
      Math.round(width),
      Math.round(height),
    ].join("|")
    return view.Memo("project-groups-home-overlay", version, () =>
      buildHomeOverlay(props, data.projects, doc, routedId, server, width, height),
    )
  }

  // ---- search dialog: projects and conversations across the whole Home scope ----------------

  function searchProjectRow(project, doc, groupName) {
    const pinned = isPinned(doc.pinnedProjects, project.key)
    return ui.frame(
      {
        direction: "row",
        key: "hp-sr-project-" + project.key,
        w: "full",
        h: 46,
        gap: 9,
        align: "center",
        px: 8,
        radius: 7,
        hover: "surface-hover",
        help: project.directory || project.key,
        onPress: () => chooseSearchProject(project),
        onContextMenu: (event) =>
          openItemMenu(event, "project", project.key, project.name || project.key),
      },
      [
        projectAvatar(project, 24),
        ui.col({ grow: 1, minW: 0, gap: 1 }, [
          ui.row({ w: "full", gap: 6, align: "center", minW: 0 }, [
            ui.text(project.name || "未命名项目", {
              size: 13,
              weight: "medium",
              color: project.missing ? "text-faint" : "text-base",
              noWrap: true,
              truncate: true,
              grow: 1,
              minW: 0,
            }),
            pinned ? ui.icon("pin", { size: 12, color: "icon-weak" }) : null,
            groupName ? ui.badge({ text: groupName, variant: "subtle", maxW: 120 }) : null,
          ].filter(Boolean)),
          ui.text(project.directory || project.key, { size: 11, color: "text-weak", noWrap: true, truncate: true }),
        ]),
      ],
    )
  }

  function searchSessionRow(entry, active, server, options) {
    const opts = options || {}
    const session = entry.session
    const waiting = L.isWaitingSession(session)
    const busy = !!session.busy || session.status === "busy"
    return ui.frame(
      {
        direction: "row",
        key: "hp-sr-session-" + session.id,
        w: "full",
        h: 46,
        gap: 8,
        align: "center",
        px: 8,
        radius: 7,
        selected: active,
        hover: active ? undefined : "surface-hover",
        help: (entry.project.name || entry.project.key) + " · " + (session.title || "未命名会话"),
        onPress: () => chooseSearchSession(session, server),
        onContextMenu: opts.onContextMenu,
      },
      [
        waiting ? dot("status-warning", "等待处理") : busy ? dot("accent", "正在运行") : ui.box({ w: 6, h: 6, shrink: false }),
        ui.col({ grow: 1, minW: 0, gap: 1 }, [
          ui.text(session.title || "未命名会话", {
            size: 13,
            color: active ? "text-strong" : "text-base",
            noWrap: true,
            truncate: true,
          }),
          ui.row({ w: "full", gap: 5, align: "center", minW: 0 }, [
            projectAvatar(entry.project, 14),
            ui.text(entry.project.name || entry.project.key, {
              size: 11,
              color: "text-weak",
              noWrap: true,
              truncate: true,
              grow: 1,
              minW: 0,
            }),
          ]),
        ]),
        opts.pinned ? ui.icon("pin", { size: 12, color: "icon-weak" }) : null,
      ].filter(Boolean),
    )
  }

  function buildSearchDialog(projects, doc, routedId, server) {
    const base = L.homeBaseProjects(projects, doc)
    const query = searchQuery.trim()
    const needle = query.toLowerCase()

    const matchedProjects = query
      ? L.searchProjects(base, query)
      : base.slice()
    matchedProjects.sort((a, b) => {
      const ap = isPinned(doc.pinnedProjects, a.key)
      const bp = isPinned(doc.pinnedProjects, b.key)
      if (ap !== bp) return ap ? -1 : 1
      if (a.active !== b.active) return a.active ? -1 : 1
      if ((b.lastActive || 0) !== (a.lastActive || 0)) return (b.lastActive || 0) - (a.lastActive || 0)
      return String(a.name).localeCompare(String(b.name))
    })

    const matchedSessions = []
    if (needle) {
      for (const project of base) {
        const projectHaystack = (
          String(project.name || "") +
          "\n" +
          String(project.directory || project.key || "")
        ).toLowerCase()
        for (const session of project.sessions || []) {
          const title = String(session.title || "未命名会话").toLowerCase()
          if (title.includes(needle) || projectHaystack.includes(needle)) matchedSessions.push({ session, project })
        }
      }
    }
    const sortedSessions = sortSessionEntries(matchedSessions, doc.sessionSort, doc.pinnedSessions)

    const searchRow = ui.row({ key: "hp-sd-search-row", w: "full", h: 38, gap: 6, align: "center" }, [
      ui.icon("search", { size: 17, color: "icon-weak" }),
      ui.field({
        key: "hp-sd-search",
        editor: homeSearchEditor,
        placeholder: "搜索项目名称、路径或对话标题…",
        grow: 1,
        minW: 0,
        h: 36,
        onSubmit: () => {},
      }),
      searchQuery
        ? iconBtn({
            key: "hp-sd-clear",
            icon: "x",
            label: "清空搜索",
            help: "清空搜索",
            color: "icon-weak",
            iconSize: 14,
            size: 26,
            onPress: () => {
              setSearchQuery("")
              focusEditor(homeSearchEditor)
            },
          })
        : null,
    ].filter(Boolean))

    const meta = ui.row({ key: "hp-sd-meta", w: "full", gap: 8, align: "center", px: 2 }, [
      ui.text(
        needle
          ? "搜索“" + query + "” · 找到 " + matchedProjects.length + " 个项目、" + sortedSessions.length + " 条对话"
          : "范围：全部当前项目（含已分组项目）",
        { size: 11, color: "text-weak", grow: 1, minW: 0, noWrap: true, truncate: true },
      ),
      ui.text("点击项目查看对话，点击对话直接打开", { size: 11, color: "text-faint", noWrap: true }),
    ])

    const projectRows = matchedProjects.map((project) => {
      const group = L.groupOf(doc, project.key)
      return searchProjectRow(project, doc, group ? group.name : "")
    })
    const projectList = projectRows.length
      ? ui.col({ key: "hp-sd-projects", w: "full", gap: 2, grow: 1, minH: 0, scrollY: true, pr: 2, pt: 2 }, projectRows)
      : homeEmpty(
          "hp-sd-projects-empty",
          "search",
          "没有匹配的项目",
          "换个关键词试试，或清空搜索查看全部当前项目。",
          { grow: 1 },
        )

    let sessionList
    if (!needle) {
      sessionList = homeEmpty(
        "hp-sd-sessions-idle",
        "search",
        "输入关键词搜索对话",
        "可以搜索对话标题、项目名称或项目路径。",
        { grow: 1 },
      )
    } else if (sortedSessions.length) {
      sessionList = ui.col(
        { key: "hp-sd-sessions", w: "full", gap: 2, grow: 1, minH: 0, scrollY: true, pr: 2, pt: 2 },
        sortedSessions.map((entry) =>
          searchSessionRow(entry, routedId === entry.session.id, server, {
            pinned: isPinned(doc.pinnedSessions, entry.session.id),
            onContextMenu: (event) =>
              openItemMenu(event, "session", entry.session.id, entry.session.title || "未命名会话", { server }),
          }),
        ),
      )
    } else {
      sessionList = homeEmpty(
        "hp-sd-sessions-empty",
        "search",
        "没有匹配的对话",
        "换个关键词试试，例如项目名或对话标题的一部分。",
        { grow: 1 },
      )
    }

    const leftHeader = ui.row({ key: "hp-sd-left-header", w: "full", h: 28, gap: 6, align: "center", px: 6 }, [
      ui.text("项目", { size: 12, weight: "semibold", color: "text-weak", grow: 1 }),
      ui.badge({ text: String(matchedProjects.length), variant: "subtle" }),
    ])
    const rightHeader = ui.row({ key: "hp-sd-right-header", w: "full", h: 28, gap: 6, align: "center", px: 6 }, [
      ui.text("对话", { size: 12, weight: "semibold", color: "text-weak", grow: 1 }),
      ui.badge({ text: String(sortedSessions.length), variant: "subtle" }),
    ])

    return ui.frame(
      {
        direction: "col",
        w: "full",
        h: "full",
        gap: 8,
        pad: 12,
        radius: 10,
        fill: "bg-base",
        border: "border-weak",
        borderWidth: 1,
      },
      [
        ui.col({ key: "hp-sd-head", w: "full", gap: 8 }, [
          ui.row({ w: "full", gap: 8, align: "center" }, [
            ui.icon("search", { size: 18, color: "icon-strong" }),
            ui.text("搜索项目与对话", { size: 16, weight: "semibold", color: "text-strong", grow: 1 }),
            ui.button({
              key: "hp-sd-close",
              text: "关闭",
              size: "small",
              variant: "ghost",
              onPress: () => Dialog.Close(),
            }),
          ]),
          searchRow,
          meta,
        ]),
        ui.divider({ key: "hp-sd-head-divider" }),
        ui.row({ key: "hp-sd-columns", w: "full", grow: 1, minH: 0, gap: 0 }, [
          ui.col({ key: "hp-sd-left", w: 320, h: "full", shrink: false, gap: 4, pr: 10 }, [leftHeader, projectList]),
          ui.divider({ vertical: true, h: "full" }),
          ui.col({ key: "hp-sd-right", grow: 1, minW: 0, h: "full", gap: 4, pl: 12 }, [rightHeader, sessionList]),
        ]),
      ],
    )
  }

  function renderSearchDialog(view) {
    const server = currentServerKey()
    const data = projectData(server)
    const doc = getDoc()
    const routed = Sessions.Routed()
    const routedId = routed ? routed.id : ""
    const version = [
      changed.Version(),
      docStore.Version(),
      data.catalog.generation,
      data.catalog.status,
      server || "",
      data.sessions.length,
      routedId,
      searchQuery,
    ].join("|")
    return view.Memo("project-groups-search-dialog", version, () =>
      buildSearchDialog(data.projects, doc, routedId, server),
    )
  }

  // ---- add-project dialog: search and add projects to one group from Home ---------------

  function buildAddProjectDialog(projects, doc) {
    const group = doc.groups.find((item) => item.id === dialog.addGroupId) || null
    if (!group) {
      return ui.col({ key: "pg-ap-missing", w: "full", h: "full", center: true, gap: 10 }, [
        ui.icon("folder", { size: 24, color: "icon-weaker" }),
        ui.text("分组不存在或已被删除", { size: 14, weight: "semibold", color: "text-base" }),
        ui.button({ key: "pg-ap-missing-close", text: "关闭", variant: "outline", onPress: closeAddProject }),
      ])
    }
    const query = dialog.search.trim()
    const candidates = L.candidateProjects(projects, doc, group.id, dialog.search, 80)
    const rows = candidates.map((project) => {
      const oldGroup = L.groupOf(doc, project.key)
      return ui.row(
        {
          key: "pg-ap-row-" + project.key,
          w: "full",
          gap: 9,
          align: "center",
          px: 8,
          py: 6,
          radius: 7,
          hover: "surface-hover",
          help: project.directory || project.key,
        },
        [
          projectAvatar(project, 24),
          ui.col({ grow: 1, minW: 0, gap: 1 }, [
            ui.row({ w: "full", gap: 6, align: "center", minW: 0 }, [
              ui.text(project.name || "未命名项目", {
                size: 13,
                weight: "medium",
                color: project.missing ? "text-faint" : "text-base",
                noWrap: true,
                truncate: true,
                grow: 1,
                minW: 0,
              }),
              !project.active ? ui.badge({ text: "无会话", variant: "subtle" }) : null,
              oldGroup
                ? ui.badge({ text: "在 " + oldGroup.name, variant: "subtle", maxW: 130 })
                : ui.badge({ text: "未分组", variant: "subtle" }),
            ].filter(Boolean)),
            ui.text(project.directory || project.key, {
              size: 11,
              color: "text-weak",
              noWrap: true,
              truncate: true,
            }),
          ]),
          ui.button({
            key: "pg-ap-add-" + project.key,
            text: oldGroup ? "移入" : "添加",
            icon: "plus",
            size: "small",
            variant: oldGroup ? "outline" : "primary",
            onPress: () => addProjectToGroupFromDialog(project.key, group.id),
          }),
        ],
      )
    })

    const list = rows.length
      ? ui.col({ key: "pg-ap-list", w: "full", gap: 2, grow: 1, minH: 0, scrollY: true, pr: 3 }, rows)
      : homeEmpty(
          "pg-ap-empty",
          query ? "search" : "circle-check",
          query ? "没有找到匹配的项目" : "没有可添加的项目",
          query
            ? "换个关键词试试，或清空搜索查看其他可添加项目。"
            : "所有已知项目都已在这个分组，或已从列表中删除。",
          { grow: 1, minH: 180 },
        )

    return ui.col({ key: "pg-ap-dialog", w: "full", h: "full", gap: 10, pad: 14 }, [
      ui.row({ key: "pg-ap-head", w: "full", gap: 10, align: "center" }, [
        ui.icon("folder-plus", { size: 20, color: "accent" }),
        ui.col({ grow: 1, minW: 0, gap: 2 }, [
          ui.row({ w: "full", gap: 8, align: "center" }, [
            ui.text("添加项目", { size: 16, weight: "semibold", color: "text-strong" }),
            ui.badge({ text: group.name, variant: "subtle", maxW: 220 }),
            addProjectCount > 0
              ? ui.badge({ text: "已添加 " + addProjectCount + " 个", variant: "subtle" })
              : null,
          ].filter(Boolean)),
          ui.text("选择要加入分组的项目；已属于其他分组的项目会移动到当前分组。", {
            size: 12,
            color: "text-weak",
            wrap: true,
          }),
        ]),
        ui.button({
          key: "pg-ap-done",
          text: "完成",
          size: "small",
          variant: "primary",
          onPress: closeAddProject,
        }),
      ]),
      ui.row(
        {
          key: "pg-ap-search-row",
          w: "full",
          h: 38,
          gap: 6,
          align: "center",
          px: 8,
          radius: 8,
          fill: "surface-1",
          border: "border-weak",
          borderWidth: 1,
        },
        [
          ui.icon("search", { size: 16, color: "icon-weak" }),
          ui.field({
            key: "pg-ap-search",
            editor: searchEditor,
            placeholder: "搜索项目名称或路径…",
            grow: 1,
            minW: 0,
            h: 34,
            onSubmit: () => {},
          }),
          query
            ? iconBtn({
                key: "pg-ap-clear",
                icon: "x",
                label: "清空搜索",
                help: "清空搜索",
                color: "icon-weak",
                iconSize: 14,
                size: 26,
                onPress: () => {
                  setSearch("")
                  focusSearchRetry()
                },
              })
            : null,
        ].filter(Boolean),
      ),
      ui.row({ key: "pg-ap-meta", w: "full", gap: 8, align: "center", px: 2 }, [
        ui.text(
          query
            ? "搜索“" + query + "” · 找到 " + candidates.length + " 个可添加项目"
            : "可添加 " + candidates.length + " 个项目",
          { size: 11, color: "text-faint", grow: 1, minW: 0, noWrap: true, truncate: true },
        ),
        ui.text("分组当前共 " + group.projectKeys.length + " 个项目", {
          size: 11,
          color: "text-faint",
          noWrap: true,
        }),
      ]),
      ui.divider({ key: "pg-ap-divider" }),
      list,
    ])
  }

  function renderAddProjectDialog(view) {
    const server = currentServerKey()
    const data = projectData(server)
    const doc = getDoc()
    const version = [
      changed.Version(),
      docStore.Version(),
      data.catalog.generation,
      data.catalog.status,
      dialog.addGroupId,
      dialog.search,
      server || "",
      data.sessions.length,
    ].join("|")
    return view.Memo("project-groups-add-project-dialog", version, () =>
      buildAddProjectDialog(data.projects, doc),
    )
  }

  // ---- manager dialog -----------------------------------------------------

  function navItem(key, viewId, icon, label, count, colorToken, activeView, options) {
    const selected = activeView === viewId
    const opts = options || {}
    return ui.frame(
      {
        direction: "row",
        key,
        w: "full",
        gap: 8,
        align: "center",
        px: 8,
        py: 7,
        radius: 6,
        selected,
        hover: selected ? undefined : "surface-hover",
        onPress: () => selectView(viewId),
        onContextMenu: opts.onContextMenu,
      },
      [
        colorToken
          ? ui.box({ w: 8, h: 8, radius: 4, fill: colorToken, shrink: false })
          : ui.icon(icon, { size: 14, color: selected ? "icon-strong" : "icon-weak" }),
        ui.text(label, {
          size: 13,
          weight: selected ? "semibold" : "regular",
          color: "text-base",
          grow: 1,
          minW: 0,
          noWrap: true,
          truncate: true,
        }),
        opts.pinned ? ui.icon("pin", { size: 11, color: "icon-weak" }) : null,
        ui.text(String(count), { size: 11, color: "text-faint" }),
      ].filter(Boolean),
    )
  }

  function buildLeftPane(doc, projects, activeView) {
    const hiddenSet = new Set(doc.hiddenProjects || [])
    const all = L.sortedProjects(projects).filter((project) => !hiddenSet.has(project.key))
    const activeUngrouped = all.filter((project) => project.active && !L.groupOf(doc, project.key))

    const rows = [
      navItem("pg-nav-all", "all", "layers", "全部项目", all.length, "", activeView),
      navItem("pg-nav-ungrouped", "ungrouped", "folder", "未分组", activeUngrouped.length, "", activeView),
    ]
    for (const group of orderedGroups(doc)) {
      rows.push(
        navItem(
          "pg-nav-" + group.id,
          group.id,
          "",
          group.name,
          group.projectKeys.length,
          L.groupColor(group),
          activeView,
          {
            pinned: isPinned(doc.pinnedGroups, group.id),
            onContextMenu: (event) => openItemMenu(event, "group", group.id, group.name),
          },
        ),
      )
    }
    if (hiddenSet.size > 0) {
      rows.push(navItem("pg-nav-hidden", "hidden", "trash-2", "已删除", hiddenSet.size, "", activeView))
    }

    return ui.col({ key: "pg-left", w: 224, h: "full", shrink: false, gap: 8, pad: 12, fill: "bg-weak" }, [
      ui.row({ w: "full", gap: 6, align: "center", px: 4, py: 2 }, [
        ui.text("分组", { size: 12, weight: "semibold", color: "text-weak", grow: 1 }),
        ui.text(String(doc.groups.length), { size: 11, color: "text-faint" }),
      ]),
      ui.button({
        key: "pg-new-group-button",
        text: "新建分组",
        icon: "plus",
        size: "small",
        variant: activeView === "new" ? "primary" : "outline",
        w: "full",
        onPress: startNewGroup,
      }),
      ui.divider({ key: "pg-left-divider" }),
      ui.col({ key: "pg-nav-list", w: "full", gap: 2, grow: 1, minH: 0, scrollY: true, pr: 2 }, rows),
      ui.row({ w: "full", gap: 6, align: "center", px: 4, py: 2 }, [
        ui.icon("circle-check", { size: 12, color: "icon-weaker" }),
        ui.text("更改会自动保存", { size: 11, color: "text-faint" }),
      ]),
    ])
  }

  function catalogHint(catalog) {
    if (catalog.status === "loading") {
      return ui.text("正在加载项目列表…", { size: 11, color: "text-faint" })
    }
    if (catalog.status === "error") {
      return ui.text("项目列表加载失败，当前只显示有会话的项目。", { size: 11, color: "status-warning", wrap: true })
    }
    return null
  }

  function managerHeader(title, description, catalog) {
    return ui.row({ w: "full", gap: 10, align: "start" }, [
      ui.col({ grow: 1, minW: 0, gap: 3 }, [
        ui.text(title, { size: 18, weight: "semibold", color: "text-strong", noWrap: true, truncate: true }),
        ui.text(description, { size: 12, color: "text-weak", wrap: true }),
      ]),
      iconBtn({
        key: "pg-refresh",
        icon: "refresh",
        label: "刷新项目列表",
        help: "刷新项目列表",
        color: "icon-weak",
        iconSize: 15,
        onPress: refreshCatalog,
      }),
    ])
  }

  function searchField(key, placeholder) {
    return ui.row({ key: key + "-row", w: "full", gap: 6, align: "center" }, [
      ui.field({
        key,
        editor: searchEditor,
        placeholder,
        grow: 1,
        minW: 0,
        onSubmit: () => {},
      }),
      dialog.search
        ? iconBtn({
            key: key + "-clear",
            icon: "x",
            label: "清空搜索",
            help: "清空搜索",
            iconSize: 14,
            onPress: () => {
              setSearch("")
              focusSearchRetry()
            },
          })
        : null,
    ].filter(Boolean))
  }

  function projectSelect(project, doc) {
    const current = L.groupIdOf(doc, project.key)
    const options = [{ value: "", label: "未分组" }].concat(
      doc.groups.map((group) => ({ value: group.id, label: group.name })),
    )
    return ui.select({
      key: "pg-sel-" + project.key,
      value: current,
      options,
      w: 132,
      onChange: (event) => assignProjectTo(project.key, event.value || ""),
    })
  }

  function projectRow(project, doc, groupId, mode) {
    const current = L.groupIdOf(doc, project.key)
    return ui.row(
      {
        key: "pg-m-" + project.key,
        w: "full",
        gap: 8,
        align: "center",
        px: 8,
        py: 6,
        radius: 7,
        hover: "surface-hover",
        help: project.directory || project.key,
      },
      [
        ui.row(
          {
            key: "pg-mo-" + project.key,
            grow: 1,
            minW: 0,
            h: "full",
            gap: 8,
            align: "center",
            help: "打开项目：" + (project.name || project.key),
            onPress: () => openProjectFromManager(project.key),
          },
          [
            projectAvatar(project, 24),
            ui.col({ grow: 1, minW: 0, gap: 1 }, [
              ui.row({ w: "full", gap: 6, align: "center", minW: 0 }, [
                ui.text(project.name || "未命名项目", {
                  size: 13,
                  weight: "medium",
                  color: project.missing ? "text-faint" : "text-base",
                  noWrap: true,
                  truncate: true,
                  grow: 1,
                  minW: 0,
                }),
                project.waiting ? dot("status-warning", "等待处理") : null,
                !project.waiting && project.busy ? dot("accent", "正在运行") : null,
                !project.active ? ui.badge({ text: "无会话", variant: "subtle" }) : null,
              ].filter(Boolean)),
              ui.text(project.directory || project.key, {
                size: 11,
                color: "text-weak",
                noWrap: true,
                truncate: true,
              }),
            ]),
          ],
        ),
        iconBtn({
          key: "pg-open-" + project.key,
          icon: "arrow-up-right",
          label: "打开项目 " + (project.name || ""),
          help: "打开项目",
          color: "icon-weak",
          iconSize: 14,
          onPress: () => openProjectFromManager(project.key),
        }),
        projectSelect(project, doc),
        mode === "group" && current === groupId
          ? iconBtn({
              key: "pg-rm-" + project.key,
              icon: "x",
              label: "把 " + (project.name || "项目") + " 移出分组",
              help: "移出分组",
              color: "icon-weak",
              iconSize: 14,
              onPress: () => unassignProjectFrom(project.key),
            })
          : null,
      ].filter(Boolean),
    )
  }

  function candidateRow(project, doc, group) {
    const oldGroup = L.groupOf(doc, project.key)
    return ui.row(
      {
        key: "pg-c-" + project.key,
        w: "full",
        gap: 8,
        align: "center",
        px: 8,
        py: 5,
        radius: 6,
        hover: "surface-hover",
        help: project.directory || project.key,
      },
      [
        projectAvatar(project, 20),
        ui.col({ grow: 1, minW: 0, gap: 1 }, [
          ui.text(project.name || "未命名项目", {
            size: 12,
            weight: "medium",
            color: "text-base",
            noWrap: true,
            truncate: true,
          }),
          ui.text(project.directory || project.key, {
            size: 10,
            color: "text-faint",
            noWrap: true,
            truncate: true,
          }),
        ]),
        oldGroup
          ? ui.badge({ text: "在 " + oldGroup.name, variant: "subtle", maxW: 110 })
          : ui.badge({ text: "未分组", variant: "subtle" }),
        ui.button({
          key: "pg-add-" + project.key,
          text: oldGroup ? "移入" : "添加",
          icon: "plus",
          size: "small",
          variant: "outline",
          onPress: () => assignProjectTo(project.key, group.id),
        }),
      ],
    )
  }

  function buildNewGroupView(doc) {
    const name = newNameEditor.Text().trim()
    return ui.col({ key: "pg-new-view", grow: 1, minW: 0, h: "full", pad: 20, gap: 14, align: "start" }, [
      ui.col({ w: "full", maxW: 560, gap: 14 }, [
        managerHeader("新建分组", "给分组起个名字，创建后就可以把项目加进来。", null),
        ui.col({ w: "full", gap: 6 }, [
          ui.text("分组名称", { size: 12, weight: "medium", color: "text-weak" }),
          ui.field({
            key: "pg-new-group-name",
            editor: newNameEditor,
            placeholder: "例如：游戏项目、工作、学习",
            w: "full",
            onSubmit: createGroupFromEditor,
          }),
        ]),
        ui.col({ w: "full", gap: 6 }, [
          ui.text("分组颜色", { size: 12, weight: "medium", color: "text-weak" }),
          colorSwatches(dialog.newColor, (token) => {
            dialog.newColor = token
            changed.Fire()
          }, "pg-new-color-"),
        ]),
        ui.row({ w: "full", gap: 8, align: "center" }, [
          ui.button({
            key: "pg-create-group",
            text: "创建分组",
            icon: "check",
            variant: "primary",
            disabled: !name,
            onPress: createGroupFromEditor,
          }),
          ui.button({
            key: "pg-cancel-new-group",
            text: "取消",
            variant: "ghost",
            onPress: () => selectView(doc.groups.length ? "all" : "ungrouped"),
          }),
        ]),
        ui.text("提示：项目可以随时在分组之间移动，也可以移回未分组。", {
          size: 11,
          color: "text-faint",
          wrap: true,
        }),
      ]),
    ])
  }

  function buildAllView(doc, projects, catalog) {
    const hiddenSet = new Set(doc.hiddenProjects || [])
    const all = L.sortedProjects(projects).filter((project) => !hiddenSet.has(project.key))
    const query = dialog.search.trim()
    const matches = query ? L.searchProjects(all, query) : all
    const rows = []

    if (query) {
      for (const project of matches) rows.push(projectRow(project, doc, "", "all"))
    } else {
      const active = all.filter((project) => project.active)
      const inactive = all.filter((project) => !project.active)
      const shownInactive = inactive.slice(0, 20)
      for (const project of active) rows.push(projectRow(project, doc, "", "all"))
      if (shownInactive.length) {
        rows.push(
          ui.text("其他已知项目（显示前 20 个）", {
            key: "pg-more-inactive-label",
            size: 11,
            weight: "semibold",
            color: "text-weak",
            pt: 8,
            pb: 2,
            px: 4,
          }),
        )
        for (const project of shownInactive) rows.push(projectRow(project, doc, "", "all"))
        if (inactive.length > shownInactive.length) {
          rows.push(
            ui.text("还有 " + (inactive.length - shownInactive.length) + " 个，输入关键词可搜索全部 " + all.length + " 个已知项目", {
              key: "pg-more-inactive-hint",
              size: 11,
              color: "text-faint",
              px: 4,
              py: 6,
              wrap: true,
            }),
          )
        }
      }
    }

    const metaText = query
      ? "找到 " + matches.length + " 个项目"
      : "当前项目 " + all.filter((p) => p.active).length + " 个 · 已知项目 " + all.length + " 个"

    const list = rows.length
      ? ui.col({ key: "pg-all-list", w: "full", gap: 2, grow: 1, minH: 0, scrollY: true, pr: 4 }, rows)
      : query
        ? emptyState("pg-all-empty", "search", "没有找到匹配的项目", "换个关键词试试，或清空搜索查看全部项目。")
        : emptyState("pg-all-empty", "layers", "还没有已知项目", "打开一个项目后，它会出现在这里，就可以把它加入分组。")

    return ui.col({ key: "pg-all-view", grow: 1, minW: 0, h: "full", pad: 18, gap: 10 }, [
      managerHeader("全部项目", "把项目分配到分组；一个项目只属于一个分组，更改会自动保存。", catalog),
      searchField("pg-all-search", "搜索项目名称或路径…"),
      ui.row({ w: "full", gap: 8, align: "center", px: 2 }, [
        ui.text(metaText, { size: 11, color: "text-faint", grow: 1 }),
        catalogHint(catalog),
      ].filter(Boolean)),
      list,
    ])
  }

  function buildUngroupedView(doc, projects, catalog) {
    const hiddenSet = new Set(doc.hiddenProjects || [])
    const openedSet = new Set(doc.openedProjects || [])
    const all = L.sortedProjects(projects).filter((project) => !hiddenSet.has(project.key))
    const ungrouped = all.filter((project) => !L.groupOf(doc, project.key))
    const query = dialog.search.trim()
    const matches = query
      ? L.searchProjects(ungrouped, query)
      : ungrouped.filter((project) => project.active || openedSet.has(project.key))
    const activeCount = ungrouped.filter((project) => project.active || openedSet.has(project.key)).length

    const rows = matches.map((project) => projectRow(project, doc, "", "ungrouped"))
    let list
    if (rows.length) {
      list = ui.col({ key: "pg-ungrouped-list", w: "full", gap: 2, grow: 1, minH: 0, scrollY: true, pr: 4 }, rows)
    } else if (query) {
      list = emptyState("pg-ungrouped-empty", "search", "没有找到匹配的项目", "换个关键词试试。")
    } else {
      list = emptyState(
        "pg-ungrouped-empty",
        "circle-check",
        "没有未分组的当前项目",
        "当前项目都已经加入分组。输入关键词可以找到尚未使用的已知项目。",
      )
    }

    return ui.col({ key: "pg-ungrouped-view", grow: 1, minW: 0, h: "full", pad: 18, gap: 10 }, [
      managerHeader(
        "未分组项目",
        "这里显示当前会话涉及、还没有加入任何分组的项目；搜索可以找到全部已知项目。",
        catalog,
      ),
      searchField("pg-ungrouped-search", "搜索未分组项目…"),
      ui.row({ w: "full", gap: 8, align: "center", px: 2 }, [
        ui.text(query ? "找到 " + matches.length + " 个项目" : "当前未分组 " + activeCount + " 个", {
          size: 11,
          color: "text-faint",
          grow: 1,
        }),
        catalogHint(catalog),
      ].filter(Boolean)),
      list,
    ])
  }

  function buildGroupView(group, doc, projects, catalog) {
    const groupPos = groupPeerPosition(doc, group.id)
    const index = groupPos.index
    const color = L.groupColor(group)
    const hiddenSet = new Set(doc.hiddenProjects || [])
    const members = orderedGroupProjects(group, doc)
      .filter((key) => !hiddenSet.has(key))
      .map((key) => projects[key] || L.placeholderProject(key))
    const renaming = dialog.renameId === group.id
    const confirmDelete = dialog.confirmDeleteId === group.id
    const candidates = L.candidateProjects(projects, doc, group.id, dialog.search, 25)

    const titleRow = renaming
      ? ui.row({ w: "full", gap: 8, align: "center" }, [
          ui.field({
            key: "pg-rename-field",
            editor: renameEditor,
            grow: 1,
            placeholder: "分组名称",
            onSubmit: saveRename,
          }),
          ui.button({
            key: "pg-rename-save",
            text: "保存",
            icon: "check",
            size: "small",
            variant: "primary",
            disabled: !renameEditor.Text().trim(),
            onPress: saveRename,
          }),
          ui.button({ key: "pg-rename-cancel", text: "取消", size: "small", variant: "ghost", onPress: cancelRename }),
        ])
      : ui.row({ w: "full", gap: 6, align: "center" }, [
          ui.box({ w: 12, h: 12, radius: 6, fill: color, shrink: false }),
          ui.text(group.name, {
            size: 18,
            weight: "semibold",
            color: "text-strong",
            grow: 1,
            minW: 0,
            noWrap: true,
            truncate: true,
          }),
          iconBtn({
            key: "pg-group-rename",
            icon: "pencil",
            label: "重命名分组",
            help: "重命名分组",
            iconSize: 15,
            onPress: () => startRename(group.id),
          }),
          iconBtn({
            key: "pg-group-up",
            icon: "arrow-up",
            label: "上移分组",
            help: "上移分组",
            iconSize: 15,
            disabled: index <= 0,
            onPress: () => moveGroupBy(group.id, -1),
          }),
          iconBtn({
            key: "pg-group-down",
            icon: "arrow-down",
            label: "下移分组",
            help: "下移分组",
            iconSize: 15,
            disabled: index >= groupPos.total - 1,
            onPress: () => moveGroupBy(group.id, 1),
          }),
          iconBtn({
            key: "pg-group-delete",
            icon: "trash-2",
            label: "删除分组",
            help: "删除分组",
            iconSize: 15,
            color: "status-danger",
            onPress: () => askDeleteGroup(group.id),
          }),
        ])

    const description = ui.text("添加或移出项目；项目只属于一个分组，改动会自动保存。", {
      size: 12,
      color: "text-weak",
      wrap: true,
    })

    const colorRow = ui.row({ w: "full", gap: 8, align: "center" }, [
      ui.text("颜色", { size: 11, color: "text-weak" }),
      colorSwatches(color, (token) => pickGroupColor(group.id, token), "pg-group-color-"),
    ])

    const deleteBanner = confirmDelete
      ? ui.frame(
          {
            key: "pg-delete-banner",
            direction: "row",
            w: "full",
            gap: 10,
            align: "center",
            pad: 10,
            radius: 8,
            fill: "surface-1",
            border: "status-danger",
            borderWidth: 1,
          },
          [
            ui.icon("triangle-alert", { size: 16, color: "status-danger" }),
            ui.col({ grow: 1, minW: 0, gap: 2 }, [
              ui.text("删除分组「" + group.name + "」？", { size: 13, weight: "semibold", color: "text-strong" }),
              ui.text("分组里的项目不会被删除，只会回到未分组。", { size: 11, color: "text-weak", wrap: true }),
            ]),
            ui.button({
              key: "pg-delete-confirm",
              text: "删除",
              size: "small",
              variant: "danger",
              onPress: () => confirmDeleteGroup(group.id),
            }),
            ui.button({
              key: "pg-delete-cancel",
              text: "取消",
              size: "small",
              variant: "ghost",
              onPress: cancelDeleteGroup,
            }),
          ],
        )
      : null

    const memberHeader = ui.row({ w: "full", gap: 6, align: "center", px: 2 }, [
      ui.text("组内项目", { size: 12, weight: "semibold", color: "text-weak" }),
      ui.badge({ text: String(members.length), variant: "subtle" }),
    ])

    const memberList = members.length
      ? ui.col(
          { key: "pg-members", w: "full", gap: 2, grow: 1, minH: 0, scrollY: true, pr: 4 },
          members.map((project) => projectRow(project, doc, group.id, "group")),
        )
      : emptyState(
          "pg-members-empty",
          "folder-plus",
          "这个分组还没有项目",
          "从下方搜索并添加项目，或直接把其他分组的项目移进来。",
          { minH: 80 },
        )

    const candidateList = candidates.length
      ? ui.col(
          { key: "pg-cand-list", w: "full", gap: 1, h: 166, scrollY: true, pr: 4 },
          candidates.map((project) => candidateRow(project, doc, group)),
        )
      : ui.col(
          { key: "pg-cand-empty", w: "full", h: 166, center: true, gap: 6 },
          [
            ui.icon("search", { size: 18, color: "icon-weaker" }),
            ui.text("没有可添加的项目", { size: 12, weight: "medium", color: "text-base" }),
            ui.text(dialog.search.trim() ? "换个关键词试试。" : "所有已知项目都已在这个分组里。", {
              size: 11,
              color: "text-weak",
              wrap: true,
              textAlign: "center",
            }),
          ],
        )

    const candidatesSection = ui.col({ key: "pg-candidates", w: "full", gap: 6, shrink: false }, [
      ui.row({ w: "full", gap: 6, align: "center" }, [
        ui.text("添加项目", { size: 12, weight: "semibold", color: "text-weak", noWrap: true }),
        ui.field({
          key: "pg-add-search",
          editor: searchEditor,
          placeholder: "搜索并添加项目…",
          grow: 1,
          minW: 0,
          onSubmit: () => {},
        }),
        dialog.search
          ? iconBtn({
              key: "pg-add-search-clear",
              icon: "x",
              label: "清空搜索",
              help: "清空搜索",
              iconSize: 14,
              onPress: () => {
                setSearch("")
                focusSearchRetry()
              },
            })
          : null,
      ].filter(Boolean)),
      candidateList,
    ])

    return ui.col({ key: "pg-group-view", grow: 1, minW: 0, h: "full", pad: 18, gap: 9 }, [
      titleRow,
      description,
      deleteBanner,
      colorRow,
      memberHeader,
      memberList,
      ui.divider({ key: "pg-group-divider" }),
      candidatesSection,
    ].filter(Boolean))
  }

  function buildHiddenView(doc, projects, catalog) {
    const hiddenKeys = doc.hiddenProjects || []
    const hiddenProjects = hiddenKeys.map((key) => projects[key] || L.placeholderProject(key))
    const query = dialog.search.trim()
    const matches = query ? L.searchProjects(hiddenProjects, query) : hiddenProjects
    const rows = matches.map((project) =>
      ui.row(
        {
          key: "pg-hidden-" + project.key,
          w: "full",
          gap: 8,
          align: "center",
          px: 8,
          py: 6,
          radius: 7,
          hover: "surface-hover",
          help: project.directory || project.key,
        },
        [
          projectAvatar(project, 22),
          ui.col({ grow: 1, minW: 0, gap: 1 }, [
            ui.text(project.name || "未命名项目", {
              size: 13,
              weight: "medium",
              color: "text-base",
              noWrap: true,
              truncate: true,
            }),
            ui.text(project.directory || project.key, {
              size: 11,
              color: "text-weak",
              noWrap: true,
              truncate: true,
            }),
          ]),
          ui.button({
            key: "pg-restore-" + project.key,
            text: "恢复",
            icon: "refresh",
            size: "small",
            variant: "outline",
            onPress: () => restoreHiddenProject(project.key, project.name || project.key),
          }),
        ],
      ),
    )
    const list = rows.length
      ? ui.col({ key: "pg-hidden-list", w: "full", gap: 2, grow: 1, minH: 0, scrollY: true, pr: 4 }, rows)
      : hiddenKeys.length === 0
        ? emptyState(
            "pg-hidden-empty",
            "circle-check",
            "没有已删除的项目",
            "在 Home 或侧边栏右键项目并选择“删除项目”后，会暂时收在这里，可以随时恢复。",
          )
        : emptyState("pg-hidden-empty", "search", "没有找到匹配的项目", "换个关键词试试，或清空搜索查看全部已删除项目。")
    return ui.col({ key: "pg-hidden-view", grow: 1, minW: 0, h: "full", pad: 18, gap: 10 }, [
      managerHeader(
        "已删除项目",
        "右键删除的项目会暂时隐藏在这里，不会删除本地文件或对话；点击“恢复”即可重新显示。",
        catalog,
      ),
      searchField("pg-hidden-search", "搜索已删除项目…"),
      ui.row({ w: "full", gap: 8, align: "center", px: 2 }, [
        ui.text(String(matches.length) + " 个已删除项目", { size: 11, color: "text-faint", grow: 1 }),
      ]),
      list,
    ])
  }

  function buildManager(projects, doc, catalog) {
    const activeView =
      dialog.view === "new" || dialog.view === "all" || dialog.view === "ungrouped" || dialog.view === "hidden"
        ? dialog.view
        : doc.groups.some((group) => group.id === dialog.view)
          ? dialog.view
          : "all"

    let right
    if (activeView === "new") right = buildNewGroupView(doc)
    else if (activeView === "all") right = buildAllView(doc, projects, catalog)
    else if (activeView === "ungrouped") right = buildUngroupedView(doc, projects, catalog)
    else if (activeView === "hidden") right = buildHiddenView(doc, projects, catalog)
    else {
      const group = doc.groups.find((item) => item.id === activeView)
      right = group ? buildGroupView(group, doc, projects, catalog) : buildAllView(doc, projects, catalog)
    }

    return ui.frame(
      {
        direction: "row",
        w: "full",
        h: "full",
        gap: 0,
        border: "border-weak",
        borderWidth: 1,
        radius: 10,
        clip: true,
        fill: "bg-base",
      },
      [buildLeftPane(doc, projects, activeView), ui.divider({ vertical: true, h: "full" }), right],
    )
  }

  function renderManager(view) {
    const server = currentServerKey()
    const data = projectData(server)
    const doc = getDoc()
    const version = [
      changed.Version(),
      docStore.Version(),
      data.catalog.generation,
      data.catalog.status,
      dialog.view,
      dialog.search,
      dialog.newName,
      dialog.renameId,
      dialog.renameText,
      dialog.confirmDeleteId,
      dialog.newColor,
      server || "",
      data.sessions.length,
    ].join("|")
    return view.Memo("project-groups-manager", version, () => buildManager(data.projects, doc, data.catalog))
  }

  // ---- contributions ------------------------------------------------------

  ctx.AddCommand({
    id: "manage",
    title: "管理项目分组",
    description: "创建、重命名和排序项目分组，并把项目移入或移出分组",
    keywords: "project groups 项目 分组 管理 整理",
    group: "项目分组",
    featured: true,
    run: () => openManager(),
  })

  ctx.AddCommand({
    id: "search",
    title: "搜索项目与对话",
    description: "搜索当前项目名称、路径以及全部对话标题",
    keywords: "search 搜索 项目 对话 会话",
    group: "项目分组",
    featured: true,
    run: () => openSearch(),
  })

  ctx.AddSlot({
    id: "sidebar-section",
    at: "sidebar.section",
    order: 0,
    render: renderSidebar,
  })

  ctx.AddSlot({
    id: "home-projects-overlay",
    at: "window.overlay",
    order: 0,
    render: renderHomeOverlay,
  })

  ctx.AddSlot({
    id: "titlebar-button",
    at: "titlebar.end",
    order: 20,
    render: () =>
      iconBtn({
        key: "pg-titlebar-manage",
        icon: "sliders-horizontal",
        label: "管理项目分组",
        help: "管理项目分组",
        iconSize: 15,
        onPress: () => openManager(),
      }),
  })

  ctx.AddSlot({
    id: "sidebar-header-button",
    at: "sidebar.header",
    order: 20,
    render: () =>
      iconBtn({
        key: "pg-header-manage",
        icon: "sliders-horizontal",
        label: "管理项目分组",
        help: "管理项目分组",
        iconSize: 15,
        onPress: () => openManager(),
      }),
  })

  ctx.AddDialog({
    id: "add-project",
    title: "添加项目",
    size: "large",
    render: renderAddProjectDialog,
    onDismiss: dismissAddProject,
  })

  ctx.AddDialog({
    id: "manage",
    title: "项目分组管理",
    size: "x-large",
    render: renderManager,
  })

  ctx.AddDialog({
    id: "search",
    title: "搜索项目与对话",
    size: "x-large",
    render: renderSearchDialog,
  })
})
