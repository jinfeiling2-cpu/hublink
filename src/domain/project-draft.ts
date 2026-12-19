import { projectModel } from "./project";
import type { Publication } from "./publication";
import { validateResumeDraftContent } from "./resume-draft";

const patterns = {
  "AI 应用": /语料|审核|上下文|模型|抽取|检索|推理|AI\b|LLM/i,
  全栈工程: /SQLite|事务|数据库|服务端|接口|路由|后端|API\b|Next\.js/i,
  可视化与系统设计: /交互|布局|渲染|画布|可视化|视图|遍历|三维|Canvas|WebGL/i,
};
export const directions = Object.keys(patterns);

// Select existing statements. Never infer personal ownership from a module.
export function projectDraft(snapshot: Publication, id: string, targetRole: string) {
  const model = projectModel(snapshot, id);
  const root = snapshot.nodes.find((node) => node.id === id);
  if (!model || !root || root.sourcePrivate || !Object.hasOwn(patterns, targetRole)) return null;
  const match = patterns[targetRole as keyof typeof patterns];
  const eligible = new Set(snapshot.nodes.filter((n) => !n.sourcePrivate).map((n) => n.id));
  const contributions = new Set(
    model.edges.filter(([, to, type]) => to === 0 && type === "contribution_to").map((e) => e[0]),
  );
  const selected = model.nodes
    .filter(
      (n, i) =>
        i &&
        eligible.has(n.id) &&
        n.type !== "contribution" &&
        n.type !== "project" &&
        match.test(n.title + " " + n.summary + " " + n.body),
    )
    .slice(0, 2);
  const results = model.edges
    .filter(([from, to, type]) => from === 0 && type === "produced" && eligible.has(model.nodes[to].id))
    .map(([, to]) => model.nodes[to])
    .filter((n) => n.type !== "contribution")
    .slice(0, 2);
  const evidence = [...new Set([...selected, ...results])];
  const summary = [
    root.summary,
    root.outcome,
    ...evidence.map((n) => n.outcome || n.summary.replace(/^src\/[^。]+。/, "")),
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 1000);
  const items = model.nodes
    .filter((n, i) => eligible.has(n.id) && n.type === "contribution" && contributions.has(i))
    .sort((a, b) => Number(match.test(b.summary)) - Number(match.test(a.summary)))
    .slice(0, 50);
  const content = validateResumeDraftContent(
    {
      target: { generalLabel: targetRole },
      entries: [
        {
          sourceNodeId: id,
          kind: "project",
          title: root.title,
          role: root.role,
          timeStart: root.timeStart,
          timeEnd: root.timeEnd,
          summary,
          sourceRefs: [id, ...evidence.map((n) => n.id)],
          targetFit: "unset",
          selectionReason: selected.length
            ? "按岗位关键词选取已有模块和成果，请核对措辞。"
            : "未找到匹配的模块，保留项目概述和已登记成果。",
          contributions: items.map((n) => ({
            sourceNodeId: n.id,
            sourceRefs: [n.id],
            text: n.summary || n.title,
            reviewStatus: "owner_confirmed",
            targetFit: "unset",
          })),
        },
      ],
    },
    snapshot.nodes,
    snapshot.edges,
  );
  return { title: (root.title + " · " + targetRole).slice(0, 120), targetRole, content };
}
