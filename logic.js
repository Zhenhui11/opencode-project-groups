// Pure data helpers for the Project Groups plugin.
// Kept free of host APIs so they can be unit-tested with plain Node.

const COLORS = [
  { token: "accent", label: "蓝色" },
  { token: "status-info", label: "青色" },
  { token: "status-success", label: "绿色" },
  { token: "status-warning", label: "琥珀" },
  { token: "status-danger", label: "红色" },
  { token: "avatar-purple", label: "紫色" },
]

const COLOR_TOKENS = COLORS.map((c) => c.token)

const GROUP_SORTS = ["manual", "name", "count"]
const PROJECT_SORTS = ["manual", "recent", "name", "sessions"]
const SESSION_SORTS = ["recent", "oldest", "title"]

function emptyDoc() {
  return {
    version: 1,
    groups: [],
    collapsedGroups: {},
    expandedProjects: {},
    sectionCollapsed: false,
    groupSort: "manual",
    projectSort: "recent",
    sessionSort: "recent",
    pinnedGroups: [],
    pinnedProjects: [],
    pinnedSessions: [],
    hiddenProjects: [],
    openedProjects: [],
  }
}

function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value)
}

function cloneDoc(doc) {
  return {
    version: 1,
    groups: doc.groups.map((g) => ({
      id: g.id,
      name: g.name,
      color: g.color,
      projectKeys: g.projectKeys.slice(),
    })),
    collapsedGroups: { ...doc.collapsedGroups },
    expandedProjects: { ...doc.expandedProjects },
    sectionCollapsed: !!doc.sectionCollapsed,
    groupSort: doc.groupSort,
    projectSort: doc.projectSort,
    sessionSort: doc.sessionSort,
    pinnedGroups: doc.pinnedGroups.slice(),
    pinnedProjects: doc.pinnedProjects.slice(),
    pinnedSessions: doc.pinnedSessions.slice(),
    hiddenProjects: doc.hiddenProjects.slice(),
    openedProjects: doc.openedProjects.slice(),
  }
}

function makeGroupId(existing) {
  const used = new Set(existing || [])
  let id = ""
  for (let i = 0; i < 20; i++) {
    id = "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
    if (!used.has(id)) break
  }
  return id
}

function normalizeDoc(raw) {
  const doc = emptyDoc()
  if (!isPlainObject(raw)) return doc

  const usedGroupIds = new Set()
  const usedProjectKeys = new Set()
  const rawGroups = Array.isArray(raw.groups) ? raw.groups : []
  for (const item of rawGroups) {
    if (!isPlainObject(item)) continue
    let id = typeof item.id === "string" && item.id.trim() ? item.id.trim() : ""
    if (!id || usedGroupIds.has(id)) id = makeGroupId(usedGroupIds)
    usedGroupIds.add(id)
    const name = typeof item.name === "string" && item.name.trim() ? item.name.trim() : "未命名分组"
    const color = COLOR_TOKENS.includes(item.color)
      ? item.color
      : COLOR_TOKENS[doc.groups.length % COLOR_TOKENS.length]
    const keys = []
    if (Array.isArray(item.projectKeys)) {
      for (const key of item.projectKeys) {
        if (typeof key !== "string" || !key || usedProjectKeys.has(key)) continue
        usedProjectKeys.add(key)
        keys.push(key)
      }
    }
    doc.groups.push({ id, name, color, projectKeys: keys })
  }

  if (isPlainObject(raw.collapsedGroups)) {
    for (const g of doc.groups) {
      if (raw.collapsedGroups[g.id]) doc.collapsedGroups[g.id] = true
    }
  }
  if (isPlainObject(raw.expandedProjects)) {
    for (const key of Object.keys(raw.expandedProjects)) {
      if (raw.expandedProjects[key]) doc.expandedProjects[key] = true
    }
  }
  doc.sectionCollapsed = !!raw.sectionCollapsed
  doc.groupSort = GROUP_SORTS.includes(raw.groupSort) ? raw.groupSort : "manual"
  doc.projectSort = PROJECT_SORTS.includes(raw.projectSort) ? raw.projectSort : "recent"
  doc.sessionSort = SESSION_SORTS.includes(raw.sessionSort) ? raw.sessionSort : "recent"
  const uniqueStrings = (value) => {
    if (!Array.isArray(value)) return []
    const seen = new Set()
    const out = []
    for (const item of value) {
      if (typeof item !== "string" || !item || seen.has(item)) continue
      seen.add(item)
      out.push(item)
    }
    return out
  }
  const groupIds = new Set(doc.groups.map((group) => group.id))
  doc.pinnedGroups = uniqueStrings(raw.pinnedGroups).filter((id) => groupIds.has(id))
  doc.pinnedProjects = uniqueStrings(raw.pinnedProjects)
  doc.pinnedSessions = uniqueStrings(raw.pinnedSessions)
  const hiddenProjects = uniqueStrings(raw.hiddenProjects)
  const hiddenSet = new Set(hiddenProjects)
  for (const group of doc.groups) {
    group.projectKeys = group.projectKeys.filter((key) => !hiddenSet.has(key))
  }
  doc.pinnedProjects = doc.pinnedProjects.filter((key) => !hiddenSet.has(key))
  doc.hiddenProjects = hiddenProjects
  doc.openedProjects = uniqueStrings(raw.openedProjects).filter((key) => !hiddenSet.has(key))
  return doc
}

function normalizeDir(dir) {
  let s = String(dir || "").trim()
  if (!s) return ""
  if (/^[A-Za-z]:[\\/]/.test(s) || s.startsWith("\\\\")) {
    s = s.replace(/\//g, "\\")
    if (/^[A-Za-z]:\\?$/.test(s)) {
      s = s.slice(0, 2) + "\\"
    } else {
      while (s.length > 1 && s.endsWith("\\")) s = s.slice(0, -1)
    }
    return s.toLowerCase()
  }
  while (s.length > 1 && s.endsWith("/")) s = s.slice(0, -1)
  return s
}

function basename(dir) {
  const s = String(dir || "").trim()
  if (!s) return "未命名项目"
  if (/^[A-Za-z]:\\?$/.test(s)) return s.slice(0, 2) + "\\"
  if (s === "/" || s === "\\") return s
  const parts = s.replace(/[\\/]+$/, "").split(/[\\/]/).filter(Boolean)
  return parts.length ? parts[parts.length - 1] : s
}

function iconUrlOf(item) {
  const icon = item && item.icon
  if (!icon || typeof icon !== "object") return ""
  if (typeof icon.url === "string" && icon.url) return icon.url
  if (typeof icon.override === "string" && /^(data:|https?:)/i.test(icon.override)) return icon.override
  return ""
}

function isWaitingSession(session) {
  return session && (session.status === "waiting-permission" || session.status === "waiting-question")
}

function isBusySession(session) {
  return !!session && (!!session.busy || session.status === "busy" || isWaitingSession(session))
}

/**
 * Build a de-duplicated project catalog from GET /api/project items and the app's sessions.
 * Project identity is the normalized canonical directory: OpenCode can keep several project
 * rows for one folder, while the sidebar shows the folder once.
 */
function buildProjectMap(catalogItems, sessions) {
  const projects = {}
  const idToKey = {}
  const items = Array.isArray(catalogItems) ? catalogItems : []

  for (const item of items) {
    if (!isPlainObject(item)) continue
    const directory = typeof item.canonical === "string" && item.canonical ? item.canonical : item.directory || ""
    const key = normalizeDir(directory)
    if (!key) continue
    if (typeof item.id === "string" && item.id) idToKey[item.id] = key
    const iconUrl = iconUrlOf(item)
    const explicitName = typeof item.name === "string" && item.name.trim() ? item.name.trim() : ""
    const active = item.time && Number.isFinite(item.time.active) ? item.time.active : 0
    const updated = item.time && Number.isFinite(item.time.updated) ? item.time.updated : 0
    const existing = projects[key]
    if (!existing) {
      projects[key] = {
        key,
        id: typeof item.id === "string" ? item.id : "",
        directory,
        canonical: directory,
        name: explicitName || basename(directory),
        nameExplicit: !!explicitName,
        iconUrl,
        known: true,
        active: false,
        busy: false,
        waiting: false,
        sessionCount: 0,
        sessions: [],
        lastActive: Math.max(active, updated),
        catalogActive: active,
      }
      continue
    }
    if (!existing.nameExplicit && explicitName) {
      existing.name = explicitName
      existing.nameExplicit = true
    }
    if (!existing.iconUrl && iconUrl) existing.iconUrl = iconUrl
    if (active > existing.catalogActive) {
      existing.catalogActive = active
      if (typeof item.id === "string" && item.id) existing.id = item.id
    }
    existing.lastActive = Math.max(existing.lastActive, active, updated)
  }

  const sessionList = Array.isArray(sessions) ? sessions : []
  for (const session of sessionList) {
    if (!isPlainObject(session)) continue
    const key = (session.projectId && idToKey[session.projectId]) || normalizeDir(session.directory)
    if (!key) continue
    let project = projects[key]
    if (!project) {
      const directory = session.directory || key
      project = projects[key] = {
        key,
        id: session.projectId || "",
        directory,
        canonical: directory,
        name: basename(directory),
        nameExplicit: false,
        iconUrl: "",
        known: false,
        active: false,
        busy: false,
        waiting: false,
        sessionCount: 0,
        sessions: [],
        lastActive: 0,
        catalogActive: 0,
      }
    }
    if (session.parentId) continue
    project.sessions.push(session)
    const stamp = (session.updated || session.created || 0)
    if (stamp > project.lastActive) project.lastActive = stamp
  }

  for (const key of Object.keys(projects)) {
    const project = projects[key]
    project.sessions.sort((a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0))
    project.sessionCount = project.sessions.length
    project.active = project.sessionCount > 0
    project.waiting = project.sessions.some(isWaitingSession)
    project.busy = project.sessions.some(isBusySession)
  }
  return projects
}

function sortedProjects(projects) {
  return Object.keys(projects)
    .map((key) => projects[key])
    .sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1
      if (b.lastActive !== a.lastActive) return b.lastActive - a.lastActive
      return String(a.name).localeCompare(String(b.name))
    })
}

/** Projects Home and search show: active sessions, grouped projects, and explicitly opened ones. */
function homeBaseProjects(projects, doc) {
  const hidden = new Set((doc && doc.hiddenProjects) || [])
  const grouped = new Set()
  for (const group of (doc && doc.groups) || []) {
    for (const key of group.projectKeys || []) grouped.add(key)
  }
  const opened = new Set((doc && doc.openedProjects) || [])
  return sortedProjects(projects).filter(
    (project) => !hidden.has(project.key) && (project.active || grouped.has(project.key) || opened.has(project.key)),
  )
}

function placeholderProject(key) {
  return {
    key,
    id: "",
    directory: key,
    canonical: key,
    name: basename(key),
    nameExplicit: false,
    iconUrl: "",
    known: false,
    active: false,
    busy: false,
    waiting: false,
    sessionCount: 0,
    sessions: [],
    lastActive: 0,
    catalogActive: 0,
    missing: true,
  }
}

function searchProjects(list, query) {
  const needle = String(query || "").trim().toLowerCase()
  if (!needle) return list.slice()
  const words = needle.split(/\s+/).filter(Boolean)
  return list.filter((p) => {
    const haystack = (String(p.name || "") + "\n" + String(p.directory || "") + "\n" + String(p.key || "")).toLowerCase()
    return words.every((word) => haystack.includes(word))
  })
}

function groupOf(doc, projectKey) {
  for (const group of doc.groups) {
    if (group.projectKeys.includes(projectKey)) return group
  }
  return null
}

function groupIdOf(doc, projectKey) {
  const group = groupOf(doc, projectKey)
  return group ? group.id : ""
}

function assignProject(doc, projectKey, groupId) {
  if (!projectKey) return cloneDoc(doc)
  const next = cloneDoc(doc)
  for (const group of next.groups) {
    group.projectKeys = group.projectKeys.filter((key) => key !== projectKey)
  }
  if (groupId) {
    const target = next.groups.find((group) => group.id === groupId)
    if (target && !target.projectKeys.includes(projectKey)) target.projectKeys.push(projectKey)
  }
  return next
}

function unassignProject(doc, projectKey) {
  return assignProject(doc, projectKey, "")
}

function createGroup(doc, name, color, id) {
  const next = cloneDoc(doc)
  const trimmed = String(name || "").trim() || defaultNewGroupName(doc)
  const groupId = id && !next.groups.some((g) => g.id === id) ? id : makeGroupId(next.groups.map((g) => g.id))
  const token = COLOR_TOKENS.includes(color) ? color : nextGroupColor(next)
  next.groups.push({ id: groupId, name: trimmed, color: token, projectKeys: [] })
  return { doc: next, id: groupId }
}

function deleteGroup(doc, groupId) {
  const next = cloneDoc(doc)
  next.groups = next.groups.filter((group) => group.id !== groupId)
  delete next.collapsedGroups[groupId]
  next.pinnedGroups = next.pinnedGroups.filter((id) => id !== groupId)
  return next
}

function renameGroup(doc, groupId, name) {
  const trimmed = String(name || "").trim()
  if (!trimmed) return cloneDoc(doc)
  const next = cloneDoc(doc)
  const group = next.groups.find((g) => g.id === groupId)
  if (group) group.name = trimmed
  return next
}

function setGroupColor(doc, groupId, color) {
  if (!COLOR_TOKENS.includes(color)) return cloneDoc(doc)
  const next = cloneDoc(doc)
  const group = next.groups.find((g) => g.id === groupId)
  if (group) group.color = color
  return next
}

function movePartitioned(keys, isPinned, targetKey, delta, swap) {
  const targetPinned = !!isPinned(targetKey)
  const indices = []
  for (let i = 0; i < keys.length; i++) {
    if (!!isPinned(keys[i]) === targetPinned) indices.push(i)
  }
  const position = indices.findIndex((i) => keys[i] === targetKey)
  if (position < 0) return false
  const nextPosition = position + delta
  if (nextPosition < 0 || nextPosition >= indices.length) return false
  swap(indices[position], indices[nextPosition])
  return true
}

function moveGroup(doc, groupId, delta) {
  const next = cloneDoc(doc)
  const pinned = new Set(next.pinnedGroups)
  const targetPinned = pinned.has(groupId)
  const indices = []
  next.groups.forEach((group, index) => {
    if (pinned.has(group.id) === targetPinned) indices.push(index)
  })
  const position = indices.findIndex((index) => next.groups[index].id === groupId)
  if (position < 0) return cloneDoc(doc)
  const nextPosition = position + delta
  if (nextPosition < 0 || nextPosition >= indices.length) return cloneDoc(doc)
  const a = indices[position]
  const b = indices[nextPosition]
  const tmp = next.groups[a]
  next.groups[a] = next.groups[b]
  next.groups[b] = tmp
  return next
}

function moveProjectInGroup(doc, groupId, projectKey, delta) {
  const next = cloneDoc(doc)
  const group = next.groups.find((item) => item.id === groupId)
  if (!group) return next
  const pinned = new Set(next.pinnedProjects)
  movePartitioned(
    group.projectKeys,
    (key) => pinned.has(key),
    projectKey,
    delta,
    (a, b) => {
      const tmp = group.projectKeys[a]
      group.projectKeys[a] = group.projectKeys[b]
      group.projectKeys[b] = tmp
    },
  )
  return next
}

function togglePinnedGroup(doc, groupId) {
  if (!doc.groups.some((group) => group.id === groupId)) return cloneDoc(doc)
  const next = cloneDoc(doc)
  const index = next.pinnedGroups.indexOf(groupId)
  if (index >= 0) next.pinnedGroups.splice(index, 1)
  else next.pinnedGroups.push(groupId)
  return next
}

function togglePinnedProject(doc, projectKey) {
  const next = cloneDoc(doc)
  const index = next.pinnedProjects.indexOf(projectKey)
  if (index >= 0) next.pinnedProjects.splice(index, 1)
  else next.pinnedProjects.push(projectKey)
  return next
}

function togglePinnedSession(doc, sessionId) {
  const next = cloneDoc(doc)
  const index = next.pinnedSessions.indexOf(sessionId)
  if (index >= 0) next.pinnedSessions.splice(index, 1)
  else next.pinnedSessions.push(sessionId)
  return next
}

/** Hide a project from the plugin's lists without touching files or sessions. */
function hideProject(doc, projectKey) {
  const next = cloneDoc(doc)
  if (!next.hiddenProjects.includes(projectKey)) next.hiddenProjects.push(projectKey)
  for (const group of next.groups) {
    group.projectKeys = group.projectKeys.filter((key) => key !== projectKey)
  }
  next.pinnedProjects = next.pinnedProjects.filter((key) => key !== projectKey)
  next.openedProjects = next.openedProjects.filter((key) => key !== projectKey)
  return next
}

function restoreProject(doc, projectKey) {
  const next = cloneDoc(doc)
  next.hiddenProjects = next.hiddenProjects.filter((key) => key !== projectKey)
  return next
}

/** Keep a project visible in Home even before it has sessions (opened via "Open project"). */
function rememberOpenedProject(doc, projectKey) {
  const next = cloneDoc(doc)
  if (projectKey && !next.openedProjects.includes(projectKey)) next.openedProjects.push(projectKey)
  return next
}

function forgetSession(doc, sessionId) {
  const next = cloneDoc(doc)
  next.pinnedSessions = next.pinnedSessions.filter((id) => id !== sessionId)
  return next
}

function setGroupSort(doc, sort) {
  const next = cloneDoc(doc)
  next.groupSort = GROUP_SORTS.includes(sort) ? sort : "manual"
  return next
}

function setProjectSort(doc, sort) {
  const next = cloneDoc(doc)
  next.projectSort = PROJECT_SORTS.includes(sort) ? sort : "recent"
  return next
}

function setSessionSort(doc, sort) {
  const next = cloneDoc(doc)
  next.sessionSort = SESSION_SORTS.includes(sort) ? sort : "recent"
  return next
}

function toggleGroupCollapsed(doc, groupId) {
  const next = cloneDoc(doc)
  if (next.collapsedGroups[groupId]) delete next.collapsedGroups[groupId]
  else next.collapsedGroups[groupId] = true
  return next
}

function setProjectExpanded(doc, projectKey, expanded) {
  const next = cloneDoc(doc)
  if (expanded) next.expandedProjects[projectKey] = true
  else delete next.expandedProjects[projectKey]
  return next
}

function setSectionCollapsed(doc, collapsed) {
  const next = cloneDoc(doc)
  next.sectionCollapsed = !!collapsed
  return next
}

function defaultNewGroupName(doc) {
  const names = new Set(doc.groups.map((g) => g.name))
  if (!names.has("新分组")) return "新分组"
  for (let i = 2; i < 1000; i++) {
    const candidate = "新分组 " + i
    if (!names.has(candidate)) return candidate
  }
  return "新分组 " + Date.now().toString(36)
}

function nextGroupColor(doc) {
  const used = new Set(doc.groups.map((g) => g.color))
  for (const token of COLOR_TOKENS) {
    if (!used.has(token)) return token
  }
  return COLOR_TOKENS[doc.groups.length % COLOR_TOKENS.length]
}

function groupColor(group) {
  return group && COLOR_TOKENS.includes(group.color) ? group.color : COLOR_TOKENS[0]
}

/** Projects offered in a group's "add" list. Empty query shows active projects, then a few inactive ones. */
function candidateProjects(projects, doc, groupId, query, inactiveLimit) {
  const group = doc.groups.find((g) => g.id === groupId)
  const member = new Set(group ? group.projectKeys : [])
  const hidden = new Set(doc.hiddenProjects || [])
  const all = sortedProjects(projects).filter((p) => !member.has(p.key) && !hidden.has(p.key))
  const needle = String(query || "").trim()
  if (needle) return searchProjects(all, needle)
  const limit = Number.isFinite(inactiveLimit) ? inactiveLimit : 25
  const active = all.filter((p) => p.active)
  const inactive = all.filter((p) => !p.active).slice(0, limit)
  return active.concat(inactive)
}

module.exports = {
  COLORS,
  COLOR_TOKENS,
  GROUP_SORTS,
  PROJECT_SORTS,
  SESSION_SORTS,
  emptyDoc,
  normalizeDoc,
  normalizeDir,
  basename,
  isWaitingSession,
  isBusySession,
  buildProjectMap,
  sortedProjects,
  homeBaseProjects,
  placeholderProject,
  searchProjects,
  groupOf,
  groupIdOf,
  assignProject,
  unassignProject,
  createGroup,
  deleteGroup,
  renameGroup,
  setGroupColor,
  moveGroup,
  moveProjectInGroup,
  togglePinnedGroup,
  togglePinnedProject,
  togglePinnedSession,
  hideProject,
  restoreProject,
  rememberOpenedProject,
  forgetSession,
  setGroupSort,
  setProjectSort,
  setSessionSort,
  toggleGroupCollapsed,
  setProjectExpanded,
  setSectionCollapsed,
  defaultNewGroupName,
  nextGroupColor,
  groupColor,
  candidateProjects,
}
