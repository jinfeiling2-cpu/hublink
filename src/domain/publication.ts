import { createHash } from "node:crypto";
import { profile, resume } from "../content/profile";
import { publicSnapshot, visibleGraph } from "./graph";
import { buildResumeProjection, type ResumeProjectionChoice } from "./resume-projection";
import { statusLabel } from "./registry";
import type { NodeRecord, EdgeRecord } from "./types";

export function fingerprint(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function safeLink(url: string) {
  try {
    const parsed = new URL(url);
    return ["http:", "https:"].includes(parsed.protocol) && !parsed.username && !parsed.password ? url : "";
  } catch {
    return "";
  }
}

function publicNode(node: NodeRecord): NodeRecord {
  const source = publicSnapshot(node.sourceSnapshot, node.sourcePrivate);
  return {
    ...node,
    sourceExternalId: "",
    sourceSnapshot: source
      ? {
          fetchedAt: source.fetchedAt,
          description: source.description,
          language: source.language,
          topics: source.topics,
          stars: source.stars ?? undefined,
          forks: source.forks ?? undefined,
          pushedAt: source.pushedAt,
          license: source.license,
          homepage: source.homepage,
          revision: source.revision ?? undefined,
          htmlUrl: source.htmlUrl ?? undefined,
          branch: source.branch ?? undefined,
        }
      : null,
    primaryUrl: node.sourcePrivate ? "" : safeLink(node.primaryUrl),
    exitLinks: node.sourcePrivate
      ? []
      : node.exitLinks.filter((link) => safeLink(link.url)).map(({ label, url }) => ({ label, url })),
    categoryIds: [...node.categoryIds].sort(),
  };
}

function projectEntry(node: NodeRecord, contributions: NodeRecord[], results: NodeRecord[]) {
  const { id, title, role, summary, outcome, status, timeStart, timeEnd, primaryUrl } = node;
  const date = [timeStart, timeEnd].filter(Boolean).join(" – ");
  return {
    id,
    title,
    role,
    summary,
    outcome,
    status,
    timeStart,
    timeEnd,
    primaryUrl,
    date,
    meta: role,
    url: "/project/" + encodeURIComponent(id),
    resultIds: results.map((item) => item.id),
    contributionIds: contributions.map((item) => item.id),
    body: [
      summary,
      ...contributions.map((item) => item.summary || item.title),
      ...results.map((item) => item.outcome || item.summary || item.title),
      outcome && "阶段与产出：" + outcome,
      status && "当前状态：" + statusLabel(status),
    ].filter(Boolean),
  };
}
export type ResumeEntry = {
  title: string;
  meta: string;
  date?: string;
  body: string[];
  id?: string;
  url?: string;
  primaryUrl?: string;
};
export function makePublication(input: NodeRecord[], edges: EdgeRecord[], choices: ResumeProjectionChoice[]) {
  const approved = input.filter(
    (n) => !n.sourcePrivate && (n.type !== "contribution" || n.contributionReview === "owner_confirmed"),
  );
  const visible = visibleGraph(approved, edges, "public");
  const parents = new Set(
    visible.nodes.filter((n) => ["project", "experience"].includes(n.type)).map((n) => n.id),
  );
  const linked = new Set(
    visible.edges.filter((e) => e.type === "contribution_to" && parents.has(e.targetId)).map((e) => e.sourceId),
  );
  const graph = visibleGraph(
    visible.nodes.filter((n) => n.type !== "contribution" || linked.has(n.id)).map(publicNode),
    visible.edges,
    "public",
  );
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const selected = buildResumeProjection(graph.nodes, choices).map(({ node }) => {
    const contributions = graph.edges
      .filter((e) => e.type === "contribution_to" && e.targetId === node.id)
      .map((e) => byId.get(e.sourceId))
      .filter((n): n is NodeRecord => n?.type === "contribution" && !n.sourcePrivate);
    const results = graph.edges
      .filter((e) => e.sourceId === node.id && e.type === "produced")
      .map((e) => byId.get(e.targetId))
      .filter((n): n is NodeRecord => !!n && !n.sourcePrivate && n.type !== "contribution");
    return projectEntry(node, [...new Set(contributions)], [...new Set(results)]);
  });
  const projects: ResumeEntry[] = [...resume.projects, ...selected];
  const content = { ...graph, profile, resume: { ...resume, projects } };
  return { ...content, version: "pub-" + fingerprint(content).slice(0, 20) };
}
export type Publication = ReturnType<typeof makePublication>;
