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

  const changed = ctx.CreateSignal()
  const docStore = Store.Value("doc", L.emptyDoc())

  const searchEditor = ctx.CreateEditor("")
  const newNameEditor = ctx.CreateEditor("")
  const renameEditor = ctx.CreateEditor("")

  const dialog = {
    view: "all",
    search: "",
    newName: "",
    renameId: "",
    renameText: "",
    confirmDeleteId: "",
    newColor: L.COLORS[0].token,
  }

  let catalogVersion = 0
  let docCache = { version: -1, doc: L.emptyDoc() }
  let homeTab = "all"
  let homeUngroupedCollapsed = false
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

  function focusEditor(editor) {
    task.spawn(async () => {
      await task.wait(0.05)
      try {
        editor.Focus()
        editor.SelectAll()
      } catch (error) {
        // Focus is a convenience only.
      }
    })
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
    if (viewId !== "new") focusEditor(searchEditor)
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
    else focusEditor(searchEditor)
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
    focusEditor(searchEditor)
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
    focusEditor(searchEditor)
  }

  function cancelRename() {
    dialog.renameId = ""
    dialog.renameText = ""
    changed.Fire()
    focusEditor(searchEditor)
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
    commit(L.deleteGroup(getDoc(), groupId))
    dialog.confirmDeleteId = ""
    if (dialog.view === groupId) {
      dialog.view = getDoc().groups.length ? "all" : "ungrouped"
      dialog.search = ""
      if (searchEditor.Text() !== "") searchEditor.SetText("")
    }
    changed.Fire()
    focusEditor(searchEditor)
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
    const nameColor = project.missing ? "text-faint" : project.active ? "text-base" : "text-weak"
    const status = project.waiting
      ? dot("status-warning", "等待处理")
      : project.busy
        ? dot("accent", "正在运行")
        : null

    const top = ui.row(
      {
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

    for (const session of project.sessions.slice(0, 6)) {
      const waiting = L.isWaitingSession(session)
      const busy = !!session.busy || session.status === "busy"
      const selected = routedId === session.id
      children.push(
        ui.row(
          {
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
          ],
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
    const items = group.projectKeys.map((key) => projects[key] || L.placeholderProject(key))

    const header = ui.row(
      {
        key: "pg-g-" + group.id,
        w: "full",
        gap: 2,
        align: "center",
        px: 4,
        py: 3,
        radius: 6,
        hover: "surface-hover",
        hoverGroup: true,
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
            ui.text(String(items.length), { size: 11, color: "text-faint" }),
          ],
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
        groups.map((group) => renderGroupBlock(group, doc, projects, routedId, props.server)),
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
    return view.Memo("project-groups-sidebar", version, () => buildSidebar(props, data.projects, doc, routedId))
  }

  // ---- Home: grouped projects in the native left projects column -----------------------------

  function setHomeTab(tab) {
    homeTab = tab
    changed.Fire()
  }

  function toggleHomeUngrouped() {
    homeUngroupedCollapsed = !homeUngroupedCollapsed
    changed.Fire()
  }

  function homeChip(key, label, count, colorToken, active, onPress) {
    return ui.row(
      {
        key,
        gap: 5,
        align: "center",
        px: 8,
        py: 4,
        radius: 12,
        selected: active,
        hover: active ? undefined : "surface-hover",
        fill: active ? undefined : "surface-1",
        maxW: 220,
        onPress,
      },
      [
        colorToken ? ui.box({ w: 6, h: 6, radius: 3, fill: colorToken, shrink: false }) : null,
        ui.text(label, {
          size: 12,
          weight: active ? "semibold" : "regular",
          color: active ? "text-strong" : "text-weak",
          noWrap: true,
          truncate: true,
          maxW: 132,
        }),
        ui.text(String(count), { size: 11, color: "text-faint", noWrap: true }),
      ].filter(Boolean),
    )
  }

  function homeProjectRow(project, doc, routedId, server, currentDirKey, flat) {
    const expanded = !!doc.expandedProjects[project.key]
    const selected = !!currentDirKey && L.normalizeDir(project.directory) === currentDirKey
    const status = project.waiting
      ? dot("status-warning", "等待处理")
      : project.busy
        ? dot("accent", "正在运行")
        : null

    const top = ui.row(
      {
        key: "hp-p-" + project.key,
        w: "full",
        gap: 2,
        align: "center",
        pl: flat ? 4 : 14,
        pr: 2,
        py: 3,
        radius: 6,
        selected,
        hover: selected ? undefined : "surface-hover",
        hoverGroup: true,
        help: project.directory || project.key,
      },
      [
        ui.row(
          {
            key: "hp-pt-" + project.key,
            grow: 1,
            minW: 0,
            gap: 6,
            align: "center",
            onPress: () => toggleProject(project.key),
          },
          [
            projectAvatar(project, 18),
            ui.text(project.name || "未命名项目", {
              size: 13,
              weight: selected ? "medium" : "regular",
              color: project.missing ? "text-faint" : selected ? "text-strong" : "text-base",
              noWrap: true,
              truncate: true,
              grow: 1,
              minW: 0,
            }),
            status,
          ].filter(Boolean),
        ),
        project.missing
          ? null
          : iconBtn({
              key: "hp-new-" + project.key,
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
          key: "hp-new-session-" + project.key,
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

    for (const session of project.sessions.slice(0, 6)) {
      const waiting = L.isWaitingSession(session)
      const busy = !!session.busy || session.status === "busy"
      const active = routedId === session.id
      children.push(
        ui.row(
          {
            key: "hp-s-" + session.id,
            w: "full",
            gap: 6,
            align: "center",
            px: 6,
            py: 4,
            radius: 5,
            selected: active,
            hover: active ? undefined : "surface-hover",
            help: session.title || "未命名会话",
            onPress: () => openSession(session, server),
          },
          [
            waiting ? dot("status-warning", "等待处理") : busy ? dot("accent", "正在运行") : ui.box({ w: 6, h: 6, shrink: false }),
            ui.text(session.title || "未命名会话", {
              size: 12,
              color: active ? "text-strong" : "text-base",
              noWrap: true,
              truncate: true,
              grow: 1,
              minW: 0,
            }),
          ],
        ),
      )
    }

    if (project.sessions.length === 0) {
      children.push(ui.text("暂无会话", { key: "hp-s-none-" + project.key, size: 11, color: "text-faint", px: 6, py: 2 }))
    } else if (project.sessions.length > 6) {
      children.push(
        ui.text("另有 " + (project.sessions.length - 6) + " 个会话", {
          key: "hp-s-more-" + project.key,
          size: 11,
          color: "text-faint",
          px: 6,
          py: 2,
        }),
      )
    }

    return ui.col({ key: "hp-pw-" + project.key, w: "full", gap: 0 }, [
      top,
      ui.col({ key: "hp-ps-" + project.key, w: "full", gap: 1, pl: 22, pr: 2, pb: 3 }, children),
    ])
  }

  function homeGroupSection(group, doc, projects, routedId, server, currentDirKey) {
    const collapsed = !!doc.collapsedGroups[group.id]
    const color = L.groupColor(group)
    const items = group.projectKeys.map((key) => projects[key] || L.placeholderProject(key))
    const header = ui.row(
      {
        key: "hp-g-" + group.id,
        w: "full",
        gap: 6,
        align: "center",
        px: 6,
        py: 5,
        radius: 6,
        hover: "surface-hover",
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
        ui.text(String(items.length), { size: 11, color: "text-faint" }),
      ],
    )
    const rows = collapsed
      ? []
      : items.length
        ? items.map((project) => homeProjectRow(project, doc, routedId, server, currentDirKey, false))
        : [ui.text("暂无项目，点击管理按钮添加", { key: "hp-ge-" + group.id, size: 11, color: "text-faint", pl: 24, py: 3, wrap: true })]
    return ui.col({ key: "hp-gw-" + group.id, w: "full", gap: 0 }, [
      header,
      ui.col({ key: "hp-gl-" + group.id, w: "full", gap: 0 }, rows),
    ])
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

  function buildHomeOverlay(props, projects, doc, routedId, server, width, height) {
    const allProjects = L.sortedProjects(projects)
    const groupedKeys = {}
    for (const group of doc.groups) {
      for (const key of group.projectKeys) groupedKeys[key] = true
    }
    // Match the native Home projects column: current/used projects, plus any project already
    // placed in a group (even if it has no recent session).
    const base = allProjects.filter((project) => project.active || groupedKeys[project.key])
    const ungrouped = base.filter((project) => !L.groupOf(doc, project.key))
    const effectiveTab =
      homeTab === "all" || homeTab === "ungrouped" || doc.groups.some((group) => group.id === homeTab)
        ? homeTab
        : "all"
    const currentDirKey = L.normalizeDir(props.directory || "")

    const header = ui.row({ key: "hp-header", w: "full", h: 28, gap: 2, align: "center", pl: 6, pr: 8 }, [
      ui.text("项目", { size: 13, weight: "semibold", color: "text-weak", grow: 1, noWrap: true }),
      iconBtn({
        key: "hp-add-project",
        icon: "folder-plus",
        label: "打开项目…",
        help: "打开项目…",
        color: "icon-weak",
        iconSize: 16,
        onPress: () => Layout.OpenProject(server || "local"),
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

    const chips = [
      homeChip("hp-tab-all", "全部", base.length, "", effectiveTab === "all", () => setHomeTab("all")),
      homeChip("hp-tab-ungrouped", "未分组", ungrouped.length, "", effectiveTab === "ungrouped", () => setHomeTab("ungrouped")),
    ]
    for (const group of doc.groups) {
      chips.push(
        homeChip(
          "hp-tab-" + group.id,
          group.name,
          group.projectKeys.length,
          L.groupColor(group),
          effectiveTab === group.id,
          () => setHomeTab(group.id),
        ),
      )
    }
    const tabs = ui.row({ key: "hp-tabs", w: "full", gap: 4, wrap: true, px: 2 }, chips)

    let rows = []
    if (effectiveTab === "all") {
      if (!doc.groups.length) {
        rows = base.length
          ? base.map((project) => homeProjectRow(project, doc, routedId, server, currentDirKey, true))
          : [ui.text("还没有项目", { key: "hp-empty-all", size: 12, color: "text-faint", px: 6, py: 12 })]
      } else {
        for (const group of doc.groups) {
          rows.push(homeGroupSection(group, doc, projects, routedId, server, currentDirKey))
        }
        const preview = ungrouped.slice(0, 24)
        const ungroupedRows = []
        if (!homeUngroupedCollapsed) {
          if (ungrouped.length) {
            for (const project of preview) {
              ungroupedRows.push(homeProjectRow(project, doc, routedId, server, currentDirKey, true))
            }
            if (ungrouped.length > preview.length) {
              ungroupedRows.push(
                ui.text("还有 " + (ungrouped.length - preview.length) + " 个未分组项目，点击上方“未分组”查看全部", {
                  key: "hp-ungrouped-more",
                  size: 11,
                  color: "text-faint",
                  px: 6,
                  py: 4,
                  wrap: true,
                }),
              )
            }
          } else {
            ungroupedRows.push(
              ui.text("所有当前项目都已分组", {
                key: "hp-ungrouped-done",
                size: 11,
                color: "text-faint",
                pl: 24,
                py: 3,
              }),
            )
          }
        }
        rows.push(
          ui.col({ key: "hp-ungrouped-section", w: "full", gap: 0 }, [
            ui.row(
              {
                key: "hp-ungrouped-head",
                w: "full",
                gap: 6,
                align: "center",
                px: 6,
                py: 5,
                radius: 6,
                hover: "surface-hover",
                onPress: toggleHomeUngrouped,
              },
              [
                ui.icon(homeUngroupedCollapsed ? "chevron-right" : "chevron-down", { size: 13, color: "icon-weak" }),
                ui.icon("folder", { size: 14, color: "icon-weak" }),
                ui.text("未分组", { size: 12, weight: "semibold", color: "text-base", grow: 1, minW: 0, noWrap: true, truncate: true }),
                ungrouped.length === 0 ? ui.icon("circle-check", { size: 13, color: "status-success" }) : null,
                ui.text(String(ungrouped.length), { size: 11, color: "text-faint" }),
              ].filter(Boolean),
            ),
            ui.col({ key: "hp-ungrouped-rows", w: "full", gap: 0 }, ungroupedRows),
          ]),
        )
      }
    } else if (effectiveTab === "ungrouped") {
      rows = ungrouped.length
        ? ungrouped.map((project) => homeProjectRow(project, doc, routedId, server, currentDirKey, true))
        : [
            ui.col({ key: "hp-empty-ungrouped", w: "full", gap: 6, center: true, py: 24 }, [
              ui.icon("circle-check", { size: 20, color: "status-success" }),
              ui.text("没有未分组项目", { size: 12, weight: "semibold", color: "text-base" }),
              ui.text("当前项目都已加入分组。", { size: 11, color: "text-weak", textAlign: "center", wrap: true }),
            ]),
          ]
    } else {
      const group = doc.groups.find((item) => item.id === effectiveTab)
      const items = group ? group.projectKeys.map((key) => projects[key] || L.placeholderProject(key)) : []
      rows = items.length
        ? items.map((project) => homeProjectRow(project, doc, routedId, server, currentDirKey, true))
        : [
            ui.col({ key: "hp-empty-group", w: "full", gap: 6, center: true, py: 24 }, [
              ui.icon("folder-plus", { size: 20, color: "icon-weaker" }),
              ui.text("这个分组还没有项目", { size: 12, weight: "semibold", color: "text-base" }),
              ui.text("点击上方滑杆按钮添加项目。", { size: 11, color: "text-weak", textAlign: "center", wrap: true }),
            ]),
          ]
    }

    const list = ui.col({ key: "hp-list", w: "full", gap: 2, grow: 1, minH: 0, scrollY: true, pr: 2, pt: 2 }, rows)

    const footer = ui.col({ key: "hp-footer", w: "full", gap: 1, px: 2, pt: 6 }, [
      homeFooterRow("hp-footer-automations", "clock", "自动化", () => {
        if (!Commands.Run("automations.open")) Commands.Run("automations.toggle")
      }),
      homeFooterRow("hp-footer-settings", "settings", "设置", () => Commands.Run("settings")),
      homeFooterRow("hp-footer-help", "help", "帮助", () => System.OpenExternal("https://opencode.ai/desktop-feedback")),
    ])

    const panelH = Math.max(360, height - 109)
    const left = Math.max(16, Math.round((width - 1056) / 2) + 24)

    return ui.col(
      {
        key: "hp-panel",
        w: 256,
        h: panelH,
        pin: { left, top: 101 },
        fill: "bg-base",
        pt: 52,
        pb: 22,
        gap: 8,
        onPress: () => {},
      },
      [header, tabs, list, footer],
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
      homeUngroupedCollapsed ? 1 : 0,
      sidebarRenderedOnRoute ? 1 : 0,
      Math.round(width),
      Math.round(height),
    ].join("|")
    return view.Memo("project-groups-home-overlay", version, () =>
      buildHomeOverlay(props, data.projects, doc, routedId, server, width, height),
    )
  }

  // ---- manager dialog -----------------------------------------------------

  function navItem(key, viewId, icon, label, count, colorToken, activeView) {
    const selected = activeView === viewId
    return ui.row(
      {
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
        ui.text(String(count), { size: 11, color: "text-faint" }),
      ],
    )
  }

  function buildLeftPane(doc, projects, activeView) {
    const all = L.sortedProjects(projects)
    const activeUngrouped = all.filter((project) => project.active && !L.groupOf(doc, project.key))

    const rows = [
      navItem("pg-nav-all", "all", "layers", "全部项目", all.length, "", activeView),
      navItem("pg-nav-ungrouped", "ungrouped", "folder", "未分组", activeUngrouped.length, "", activeView),
    ]
    for (const group of doc.groups) {
      rows.push(
        navItem(
          "pg-nav-" + group.id,
          group.id,
          "",
          group.name,
          group.projectKeys.length,
          L.groupColor(group),
          activeView,
        ),
      )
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
              focusEditor(searchEditor)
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
    const all = L.sortedProjects(projects)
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
    const all = L.sortedProjects(projects)
    const ungrouped = all.filter((project) => !L.groupOf(doc, project.key))
    const query = dialog.search.trim()
    const matches = query ? L.searchProjects(ungrouped, query) : ungrouped.filter((project) => project.active)
    const activeCount = ungrouped.filter((project) => project.active).length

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
    const index = doc.groups.findIndex((item) => item.id === group.id)
    const color = L.groupColor(group)
    const members = group.projectKeys.map((key) => projects[key] || L.placeholderProject(key))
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
            disabled: index >= doc.groups.length - 1,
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
                focusEditor(searchEditor)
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

  function buildManager(projects, doc, catalog) {
    const activeView =
      dialog.view === "new" || dialog.view === "all" || dialog.view === "ungrouped"
        ? dialog.view
        : doc.groups.some((group) => group.id === dialog.view)
          ? dialog.view
          : "all"

    let right
    if (activeView === "new") right = buildNewGroupView(doc)
    else if (activeView === "all") right = buildAllView(doc, projects, catalog)
    else if (activeView === "ungrouped") right = buildUngroupedView(doc, projects, catalog)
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
    id: "manage",
    title: "项目分组管理",
    size: "x-large",
    render: renderManager,
  })
})
