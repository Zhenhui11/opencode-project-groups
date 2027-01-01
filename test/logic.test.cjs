const assert = require("node:assert/strict")
const L = require("../logic.js")

// normalizeDoc -------------------------------------------------------------------------------
let doc = L.normalizeDoc(null)
assert.deepEqual(doc, L.emptyDoc())

doc = L.normalizeDoc({
  groups: [
    { id: "a", name: " 游戏 ", color: "accent", projectKeys: ["k1", "k2", "k1"] },
    { id: "a", name: "重复", color: "bad", projectKeys: ["k2", "k3"] },
  ],
  collapsedGroups: { a: true, gone: true },
  expandedProjects: { k1: true, k9: false },
  sectionCollapsed: 1,
})
assert.equal(doc.groups.length, 2)
assert.equal(doc.groups[0].name, "游戏")
assert.deepEqual(doc.groups[0].projectKeys, ["k1", "k2"])
assert.notEqual(doc.groups[1].id, "a")
assert.deepEqual(doc.groups[1].projectKeys, ["k3"])
assert.equal(doc.groups[1].color, L.COLORS[1].token)
assert.deepEqual(doc.collapsedGroups, { a: true })
assert.deepEqual(doc.expandedProjects, { k1: true })
assert.equal(doc.sectionCollapsed, true)

// normalizeDir / basename --------------------------------------------------------------------
assert.equal(L.normalizeDir("E:\\work\\Game\\"), "e:\\work\\game")
assert.equal(L.normalizeDir("e:/work/Game"), "e:\\work\\game")
assert.equal(L.normalizeDir("C:\\"), "c:\\")
assert.equal(L.normalizeDir("/Users/demo/code/lumen/"), "/Users/demo/code/lumen")
assert.equal(L.basename("E:\\work\\Game"), "Game")
assert.equal(L.basename("/Users/demo/code/lumen"), "lumen")
assert.equal(L.basename("C:\\"), "C:\\")

// buildProjectMap: dedupe catalog rows, merge sessions, ignore child sessions ----------------
const catalog = [
  { id: "old", canonical: "E:\\work\\Game", icon: { url: "data:image/png;base64,old" }, time: { active: 10, updated: 10 } },
  { id: "new", canonical: "e:/work/Game/", name: "游戏项目", icon: { url: "data:image/png;base64,new" }, time: { active: 20, updated: 20 } },
  { id: "idle", canonical: "E:\\work\\Idle", time: { active: 5, updated: 5 } },
  { id: "solo", canonical: "C:\\Users\\demo", time: { active: 1, updated: 1 } },
]
const sessions = [
  { id: "s1", projectId: "old", directory: "E:\\work\\Game", title: "旧会话", updated: 100, busy: true },
  { id: "s2", projectId: "new", directory: "E:\\work\\Game", title: "新会话", updated: 200, status: "waiting-permission" },
  { id: "s3", projectId: "new", directory: "E:\\work\\Game", title: "子会话", parentId: "s2", updated: 300 },
  { id: "s4", projectId: "missing", directory: "E:\\work\\Ghost", title: "幽灵", updated: 50 },
]
const map = L.buildProjectMap(catalog, sessions)
assert.deepEqual(Object.keys(map).sort(), ["c:\\users\\demo", "e:\\work\\game", "e:\\work\\ghost", "e:\\work\\idle"].sort())

const game = map["e:\\work\\game"]
assert.equal(game.name, "游戏项目")
assert.equal(game.iconUrl, "data:image/png;base64,old")
assert.equal(game.id, "new")
assert.equal(game.sessionCount, 2)
assert.equal(game.active, true)
assert.equal(game.busy, true)
assert.equal(game.waiting, true)
assert.deepEqual(game.sessions.map((session) => session.id), ["s2", "s1"])
assert.equal(map["e:\\work\\idle"].active, false)
assert.equal(map["e:\\work\\ghost"].active, true)
assert.equal(map["e:\\work\\ghost"].name, "Ghost")

// groups ------------------------------------------------------------------------------------
doc = L.emptyDoc()
let result = L.createGroup(doc, "游戏项目", "accent", "g1")
assert.equal(result.id, "g1")
doc = result.doc
result = L.createGroup(doc, "工具", "status-info", "g2")
doc = result.doc

doc = L.assignProject(doc, "e:\\work\\game", "g1")
doc = L.assignProject(doc, "e:\\work\\idle", "g1")
doc = L.assignProject(doc, "e:\\work\\idle", "g2") // move between groups
assert.deepEqual(doc.groups[0].projectKeys, ["e:\\work\\game"])
assert.deepEqual(doc.groups[1].projectKeys, ["e:\\work\\idle"])
assert.equal(L.groupIdOf(doc, "e:\\work\\idle"), "g2")

doc = L.moveGroup(doc, "g2", -1)
assert.deepEqual(doc.groups.map((group) => group.id), ["g2", "g1"])
doc = L.renameGroup(doc, "g2", "  工具链  ")
assert.equal(doc.groups[0].name, "工具链")
doc = L.renameGroup(doc, "g2", "   ")
assert.equal(doc.groups[0].name, "工具链")
doc = L.setGroupColor(doc, "g2", "status-success")
assert.equal(doc.groups[0].color, "status-success")
doc = L.setGroupColor(doc, "g2", "not-a-color")
assert.equal(doc.groups[0].color, "status-success")

doc = L.toggleGroupCollapsed(doc, "g2")
assert.equal(doc.collapsedGroups.g2, true)
doc = L.toggleGroupCollapsed(doc, "g2")
assert.equal(doc.collapsedGroups.g2, undefined)
doc = L.setProjectExpanded(doc, "e:\\work\\game", true)
assert.equal(doc.expandedProjects["e:\\work\\game"], true)
doc = L.setSectionCollapsed(doc, true)
assert.equal(doc.sectionCollapsed, true)

doc = L.unassignProject(doc, "e:\\work\\game")
assert.equal(L.groupIdOf(doc, "e:\\work\\game"), "")
doc = L.assignProject(doc, "e:\\work\\game", "g2")
doc = L.deleteGroup(doc, "g2")
assert.deepEqual(doc.groups.map((group) => group.id), ["g1"])
assert.equal(L.groupIdOf(doc, "e:\\work\\game"), "")

// search / candidates -----------------------------------------------------------------------
assert.deepEqual(L.searchProjects([game, map["e:\\work\\idle"]], "游戏").map((p) => p.key), ["e:\\work\\game"])
assert.deepEqual(L.searchProjects([game, map["e:\\work\\idle"]], "work idle").map((p) => p.key), ["e:\\work\\idle"])

doc = L.emptyDoc()
doc = L.createGroup(doc, "A", "accent", "ga").doc
doc = L.assignProject(doc, "e:\\work\\game", "ga")
const candidates = L.candidateProjects(map, doc, "ga", "")
assert.ok(!candidates.some((p) => p.key === "e:\\work\\game"))
assert.equal(candidates[0].key, "e:\\work\\ghost")
assert.equal(L.candidateProjects(map, doc, "ga", "游戏").length, 0)

// sorting -----------------------------------------------------------------------------------
doc = L.emptyDoc()
doc = L.createGroup(doc, "A", "accent", "ga").doc
doc = L.assignProject(doc, "k1", "ga")
doc = L.assignProject(doc, "k2", "ga")
doc = L.assignProject(doc, "k3", "ga")
doc = L.moveProjectInGroup(doc, "ga", "k3", -1)
assert.deepEqual(doc.groups[0].projectKeys, ["k1", "k3", "k2"])
doc = L.moveProjectInGroup(doc, "ga", "k3", -1)
assert.deepEqual(doc.groups[0].projectKeys, ["k3", "k1", "k2"])
doc = L.moveProjectInGroup(doc, "ga", "k3", -1)
assert.deepEqual(doc.groups[0].projectKeys, ["k3", "k1", "k2"])
doc = L.setGroupSort(doc, "count")
assert.equal(doc.groupSort, "count")
doc = L.setGroupSort(doc, "bad")
assert.equal(doc.groupSort, "manual")
doc = L.setProjectSort(doc, "name")
assert.equal(doc.projectSort, "name")
doc = L.setProjectSort(doc, "bad")
assert.equal(doc.projectSort, "recent")
doc = L.setSessionSort(doc, "title")
assert.equal(doc.sessionSort, "title")
doc = L.setSessionSort(doc, "bad")
assert.equal(doc.sessionSort, "recent")
doc = L.normalizeDoc({ groupSort: "name", projectSort: "manual", sessionSort: "oldest" })
assert.equal(doc.groupSort, "name")
assert.equal(doc.projectSort, "manual")
assert.equal(doc.sessionSort, "oldest")

// pinned groups / projects / sessions ---------------------------------------------------------
doc = L.emptyDoc()
doc = L.createGroup(doc, "G1", "accent", "g1").doc
doc = L.createGroup(doc, "G2", "status-info", "g2").doc
doc = L.createGroup(doc, "G3", "status-success", "g3").doc
doc = L.assignProject(doc, "k1", "g1")
doc = L.assignProject(doc, "k2", "g1")
doc = L.assignProject(doc, "k3", "g1")
doc = L.togglePinnedGroup(doc, "g2")
assert.deepEqual(doc.pinnedGroups, ["g2"])
assert.deepEqual(doc.groups.map((g) => g.id), ["g1", "g2", "g3"])
doc = L.moveGroup(doc, "g2", -1)
assert.deepEqual(doc.groups.map((g) => g.id), ["g1", "g2", "g3"]) // pinned cannot cross unpinned
doc = L.togglePinnedGroup(doc, "g3")
assert.deepEqual(doc.pinnedGroups, ["g2", "g3"])
doc = L.moveGroup(doc, "g3", -1)
assert.deepEqual(doc.groups.map((g) => g.id), ["g1", "g3", "g2"]) // reorder within pinned only
doc = L.togglePinnedGroup(doc, "g2")
assert.deepEqual(doc.pinnedGroups, ["g3"])
doc = L.togglePinnedGroup(doc, "missing")
assert.deepEqual(doc.pinnedGroups, ["g3"])

const pinnedDeleteDoc = L.deleteGroup(doc, "g3")
assert.deepEqual(pinnedDeleteDoc.pinnedGroups, [])

doc = L.togglePinnedProject(doc, "k2")
doc = L.moveProjectInGroup(doc, "g1", "k2", -1)
assert.deepEqual(doc.groups[0].projectKeys, ["k1", "k2", "k3"])
doc = L.togglePinnedProject(doc, "k3")
assert.deepEqual(doc.pinnedProjects, ["k2", "k3"])
doc = L.moveProjectInGroup(doc, "g1", "k3", -1)
assert.deepEqual(doc.groups[0].projectKeys, ["k1", "k3", "k2"])
doc = L.togglePinnedProject(doc, "k2")
assert.deepEqual(doc.pinnedProjects, ["k3"])

doc = L.togglePinnedSession(doc, "s1")
doc = L.togglePinnedSession(doc, "s2")
assert.deepEqual(doc.pinnedSessions, ["s1", "s2"])
doc = L.togglePinnedSession(doc, "s1")
assert.deepEqual(doc.pinnedSessions, ["s2"])

doc = L.normalizeDoc({ groups: [{ id: "g1", name: "G1", projectKeys: [] }], pinnedGroups: ["g1", "gone", "g1"], pinnedProjects: ["k1", "k1"], pinnedSessions: ["s1", "s1"] })
assert.deepEqual(doc.pinnedGroups, ["g1"])
assert.deepEqual(doc.pinnedProjects, ["k1"])
assert.deepEqual(doc.pinnedSessions, ["s1"])

// hidden (deleted) projects and forgotten sessions --------------------------------------------
let deleteDoc = L.emptyDoc()
deleteDoc = L.createGroup(deleteDoc, "G1", "accent", "g1").doc
deleteDoc = L.assignProject(deleteDoc, "k1", "g1")
deleteDoc = L.assignProject(deleteDoc, "k2", "g1")
deleteDoc = L.togglePinnedProject(deleteDoc, "k2")
deleteDoc = L.togglePinnedSession(deleteDoc, "s1")
deleteDoc = L.hideProject(deleteDoc, "k2")
assert.deepEqual(deleteDoc.hiddenProjects, ["k2"])
assert.deepEqual(deleteDoc.groups[0].projectKeys, ["k1"])
assert.deepEqual(deleteDoc.pinnedProjects, [])
deleteDoc = L.hideProject(deleteDoc, "k2")
assert.deepEqual(deleteDoc.hiddenProjects, ["k2"])
deleteDoc = L.forgetSession(deleteDoc, "s1")
assert.deepEqual(deleteDoc.pinnedSessions, [])
deleteDoc = L.restoreProject(deleteDoc, "k2")
assert.deepEqual(deleteDoc.hiddenProjects, [])
deleteDoc = L.restoreProject(deleteDoc, "missing")
assert.deepEqual(deleteDoc.hiddenProjects, [])

const normalizedHidden = L.normalizeDoc({
  groups: [{ id: "g1", name: "G1", projectKeys: ["k1", "k2"] }],
  pinnedProjects: ["k1", "k2"],
  hiddenProjects: ["k2", "k2", "", 5],
})
assert.deepEqual(normalizedHidden.hiddenProjects, ["k2"])
assert.deepEqual(normalizedHidden.groups[0].projectKeys, ["k1"])
assert.deepEqual(normalizedHidden.pinnedProjects, ["k1"])

const candidateMap = {
  k1: { key: "k1", name: "K1", active: true, sessionCount: 1 },
  k2: { key: "k2", name: "K2", active: true, sessionCount: 1 },
  k3: { key: "k3", name: "K3", active: true, sessionCount: 1 },
}
let candidateDoc = L.createGroup(L.emptyDoc(), "G1", "accent", "g1").doc
candidateDoc = L.assignProject(candidateDoc, "k2", "g1")
candidateDoc = L.hideProject(candidateDoc, "k2")
const visibleCandidates = L.candidateProjects(candidateMap, candidateDoc, "g1", "", 25)
assert.deepEqual(visibleCandidates.map((project) => project.key).sort(), ["k1", "k3"])

// opened projects stay visible before they have sessions -------------------------------------
let openedDoc = L.emptyDoc()
openedDoc = L.rememberOpenedProject(openedDoc, "k1")
openedDoc = L.rememberOpenedProject(openedDoc, "k1")
openedDoc = L.rememberOpenedProject(openedDoc, "k2")
assert.deepEqual(openedDoc.openedProjects, ["k1", "k2"])
openedDoc = L.hideProject(openedDoc, "k2")
assert.deepEqual(openedDoc.openedProjects, ["k1"])
const normalizedOpened = L.normalizeDoc({
  hiddenProjects: ["k3"],
  openedProjects: ["k1", "k1", "k3", "", 9],
})
assert.deepEqual(normalizedOpened.openedProjects, ["k1"])

const homeBaseMap = {
  active: { key: "active", name: "Active", active: true, sessionCount: 1 },
  grouped: { key: "grouped", name: "Grouped", active: false, sessionCount: 0 },
  opened: { key: "opened", name: "Opened", active: false, sessionCount: 0 },
  idle: { key: "idle", name: "Idle", active: false, sessionCount: 0 },
  hidden: { key: "hidden", name: "Hidden", active: true, sessionCount: 1 },
}
let homeBaseDoc = L.createGroup(L.emptyDoc(), "G1", "accent", "g1").doc
homeBaseDoc = L.assignProject(homeBaseDoc, "grouped", "g1")
homeBaseDoc = L.rememberOpenedProject(homeBaseDoc, "opened")
homeBaseDoc = L.hideProject(homeBaseDoc, "hidden")
assert.deepEqual(
  L.homeBaseProjects(homeBaseMap, homeBaseDoc).map((project) => project.key).sort(),
  ["active", "grouped", "opened"],
)

console.log("logic tests passed")
