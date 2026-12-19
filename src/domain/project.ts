import { hublinkNodes } from "@/content/hublink";
import { milestones } from "@/content/project-history";
import { nodeTypeById, views } from "./registry";
import type { Publication } from "./publication";
import type { NodeRecord } from "./types";

const repository = "https://github.com/jinfeiling2-cpu/hublink";
const version = "main";
const baseline = new Map(hublinkNodes.map((n) => [n.id, n.timeStart]));
const names = new Map([
  ["app", "应用路由"],
  ["domain", "图谱规则"],
  ["components", "交互视图"],
  ["db", "数据存储"],
  ["lib", "公共服务"],
]);

function describe(n: NodeRecord, internal: boolean) {
  const path =
    internal && n.id.startsWith("hublink.")
      ? n.summary.match(/^(src\/[\w./\[\]-]+|docs\/框架说明.md|README.md)/)?.[1]
      : undefined;
  const link = path
    ? repository + "/" + (path.includes(".") ? "blob" : "tree") + "/" + version + "/" + path
    : n.primaryUrl;
  return {
    id: n.id,
    title: internal && n.id.startsWith("hublink.") ? (names.get(n.title) ?? n.title) : n.title,
    summary: n.summary,
    body: n.body,
    type: n.type,
    kind: nodeTypeById(n.type)?.label ?? n.type,
    role: n.role,
    outcome: n.outcome,
    status: n.status,
    time: n.timeStart,
    link,
    links: n.exitLinks,
  };
}

// Follow the project's own branches, not the rest of a shared topic's graph.
export function projectModel(snapshot: Publication, id: string) {
  const root = snapshot.nodes.find((n) => n.id === id && n.type === "project");
  if (!root) return null;
  const internal = id === "hublink";
  const byId = new Map(snapshot.nodes.map((n) => [n.id, n]));
  const included = new Set([id]);
  const expand = new Set([id]);
  const structural = new Set(["contains", "step", "produced", "implements", "depends_on", "feeds", "leads_to"]);
  for (const current of expand) {
    for (const e of snapshot.edges) {
      if (e.sourceId === current && (current === id || structural.has(e.type))) {
        included.add(e.targetId);
        if (structural.has(e.type) && byId.get(e.targetId)?.type !== "project") expand.add(e.targetId);
      }
      if (e.targetId === current && (e.type === "contribution_to" || current === id)) included.add(e.sourceId);
    }
  }
  const nodes = Array.from(included, (key) => describe(byId.get(key)!, internal));
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  const edges: [number, number, string, string][] = [];
  for (const edge of snapshot.edges) {
    const from = index.get(edge.sourceId),
      to = index.get(edge.targetId);
    if (from !== undefined && to !== undefined) edges.push([from, to, edge.type, edge.label]);
  }
  const history = [
    ...(internal
      ? milestones.map(([date, name, sha, title, body]) => ({
          date: "2026." + date,
          name,
          title,
          body,
          url: repository + "/commit/" + sha,
        }))
      : []),
    ...nodes
      .filter((n) => n.type === "decision" || (n.time && (!internal || n.time !== baseline.get(n.id))))
      .sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""))
      .map((n) => ({
        date: n.time || "未登记时间",
        name: n.title,
        title: n.title,
        body: n.body || n.summary,
        url: n.link,
      })),
  ];
  return {
    version: snapshot.version,
    nodes,
    edges,
    history,
    views: views.map((v) => v.name),
    link: root.primaryUrl || (internal ? repository : ""),
  };
}
export type ProjectModel = NonNullable<ReturnType<typeof projectModel>>;
