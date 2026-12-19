import type Database from "better-sqlite3";
import { runCorpusPipeline } from "@/agents/orchestrator";
import { applyProposalReviews } from "@/agents/reviews";
import type { GraphProposal } from "@/agents/schemas";
import { fingerprint } from "@/domain/publication";
import { nodeInputSchema } from "@/domain/schema";
import { edgeTypeById } from "@/domain/registry";
import {
  getDb,
  createNode,
  createContributionNode,
  createEdge,
  listNodes,
  listEdges,
  updateNode,
  draftPublication,
  readPublication,
  writePublication,
} from "./store";

export type ImportRow = {
  candidate_id: string;
  kind: string;
  record_id: string;
  digest: string;
  provenance: string;
  imported_at: string;
};
export function reviewedInputs() {
  return applyProposalReviews(runCorpusPipeline()).graphPreview.proposals;
}
export function importRows(db = getDb()) {
  return db.prepare("SELECT * FROM corpus_imports").all() as ImportRow[];
}
export function digest(proposal: GraphProposal) {
  return fingerprint(proposal);
}
export function planImport(db: Database.Database, all: GraphProposal[]) {
  const approved = all.filter((p) => p.reviewStatus === "approved");
  const rows = importRows(db);
  const nodes = listNodes("all", db),
    edges = listEdges("all", db);
  const pending = approved.filter(
    (p) =>
      !rows.some(
        (r) =>
          r.candidate_id === p.candidateId &&
          r.digest === digest(p) &&
          (p.kind === "node" ? nodes : edges).some((n) => n.id === r.record_id),
      ),
  );
  return { pending, rows, nodes, edges, token: fingerprint([approved, rows, nodes, edges]) };
}
export class ReviewError extends Error {}
function check(value: unknown, message: string): asserts value {
  if (!value) throw new ReviewError(message);
}
export function importApproved(db: Database.Database, form: FormData, load = reviewedInputs) {
  return db
    .transaction(() => {
      const all = load();
      const plan = planImport(db, all);
      const { pending, rows, nodes, edges } = plan;
      check(form.get("token") === plan.token, "审核或图谱已有变化，请刷新后重新比较。");
      const selected = new Set(form.getAll("selected").map(String));
      const items = pending.filter((p) => selected.has(p.id));
      check(items.length && items.length === selected.size, "请选择仍有效的已批准条目。");
      check(new Set(all.map((p) => p.candidateId)).size === all.length, "候选编号重复，请检查来源。");
      const targets = new Map(
        rows
          .filter((r) => r.kind === "node" && nodes.some((n) => n.id === r.record_id))
          .map((r) => [r.candidate_id, r.record_id]),
      );
      const remember = db.prepare(`INSERT INTO corpus_imports VALUES(?,?,?,?,?,?)
 ON CONFLICT(candidate_id) DO UPDATE SET record_id=excluded.record_id,digest=excluded.digest,provenance=excluded.provenance,imported_at=excluded.imported_at`);
      function save(p: GraphProposal, id: string) {
        check(
          !rows.some((r) => r.kind === p.kind && r.record_id === id && r.candidate_id !== p.candidateId),
          "该条目已关联其他来源。",
        );
        remember.run(
          p.candidateId,
          p.kind,
          id,
          digest(p),
          JSON.stringify({ proposalId: p.id, evidence: p.evidence }),
          new Date().toISOString(),
        );
      }
      const createdContributions = new Set<string>();
      for (const p of [...items].sort(
        (a, b) => Number(a.payload.type === "contribution") - Number(b.payload.type === "contribution"),
      )) {
        if (p.kind !== "node") continue;
        const oldId = targets.get(p.candidateId) || String(form.get("merge." + p.id) || "");
        const old = nodes.find((n) => n.id === oldId);
        check(!oldId || old?.type === p.payload.type, "合并对象不存在或类型不同。");
        check(
          !oldId || ![...targets].some(([key, id]) => key !== p.candidateId && id === oldId),
          "不能把多个候选合并至同一节点。",
        );
        const fields = {
          ...p.payload,
          visibility: "personal",
          contributionReview: p.payload.type === "contribution" ? "owner_unconfirmed" : null,
        };
        if (old) {
          for (const key of ["title", "summary", "body"] as const) {
            if (!form.has("use." + p.id + "." + key)) fields[key] = old[key];
          }
        }
        const parsed = nodeInputSchema.safeParse(fields);
        check(parsed.success, parsed.error?.issues[0]?.message ?? "候选字段无效");
        check(parsed.data.summary || parsed.data.body, "请在审核中补充适合阅读的说明。");
        const input = {
          ...parsed.data,
          sourceKind: "",
          sourceExternalId: "",
          sourcePrivate: false,
          sourceSnapshot: null,
        };
        let id: string;
        if (old) {
          // Preserve human fields and source identity. Re-confirm changed personal claims.
          const merged = { ...old, title: input.title, summary: input.summary, body: input.body };
          if (old.type === "contribution") {
            merged.visibility = "personal";
            merged.contributionReview = "owner_unconfirmed";
          }
          updateNode(old.id, merged, db);
          id = old.id;
        } else {
          if (input.type === "contribution") {
            const relation = items.find(
              (edge) =>
                edge.kind === "edge" &&
                edge.payload.type === "contribution_to" &&
                edge.payload.sourceCandidateId === p.candidateId,
            );
            const parent = relation?.kind === "edge" && targets.get(relation.payload.targetCandidateId);
            check(parent, "新贡献需要一起批准并录入贡献关系与项目。");
            id = createContributionNode(input, parent, db);
            createdContributions.add(id);
          } else id = createNode(input, db);
        }
        targets.set(p.candidateId, id);
        save(p, id);
      }
      for (const p of items) {
        if (p.kind !== "edge") continue;
        const e = p.payload;
        const sourceId = targets.get(e.sourceCandidateId),
          targetId = targets.get(e.targetCandidateId);
        check(sourceId && targetId && sourceId !== targetId, "请先批准并选择连接两端的节点。");
        check(edgeTypeById(e.type) && Number.isInteger(e.sortOrder), "连接类型或顺序无效。");
        const current = listEdges("all", db);
        const old = rows.find((r) => r.kind === "edge" && r.candidate_id === p.candidateId);
        const existing = current.find(
          (row) =>
            row.sourceId === sourceId &&
            row.targetId === targetId &&
            row.type === e.type &&
            row.id !== old?.record_id,
        );
        const generated =
          existing && createdContributions.has(sourceId) && e.type === "contribution_to" ? existing : null;
        check(!existing || generated, "已存在同类连接，请先在后台核对。");
        if (e.type === "contribution_to") {
          const records = listNodes("all", db);
          check(
            !current.some(
              (row) =>
                row.type === "contribution_to" &&
                row.sourceId === sourceId &&
                row.id !== old?.record_id &&
                row.id !== generated?.id,
            ),
            "该贡献已有归属，请在节点页核对。",
          );
          check(
            records.some((n) => n.id === sourceId && n.type === "contribution") &&
              records.some((n) => n.id === targetId && ["project", "experience"].includes(n.type)),
            "贡献与项目类型不匹配。",
          );
        }
        const edge = {
          sourceId,
          targetId,
          type: e.type,
          label: e.label,
          strength: e.strength,
          sortOrder: e.sortOrder,
        };
        const edgeId = generated?.id ?? (old && edges.some((x) => x.id === old.record_id) ? old.record_id : null);
        if (edgeId) {
          db.prepare(
            "UPDATE edges SET source_id=?,target_id=?,type=?,label=?,strength=?,sort_order=? WHERE id=?",
          ).run(sourceId, targetId, e.type, e.label, e.strength, e.sortOrder, edgeId);
          save(p, edgeId);
        } else save(p, createEdge(edge, db));
      }
      return items.length;
    })
    .immediate();
}

export function preview(db = getDb(), load = reviewedInputs) {
  const active = readPublication(db),
    next = draftPublication(db);
  const mappings = importRows(db);
  const current = mappings.length ? load() : [];
  const stale = mappings.filter(
    (r) =>
      !current.some(
        (p) => p.candidateId === r.candidate_id && p.reviewStatus === "approved" && digest(p) === r.digest,
      ),
  );
  const blocked = stale.filter((r) =>
    (r.kind === "node" ? next.nodes : next.edges).some((n) => n.id === r.record_id),
  );
  return { active, next, stale, blocked, token: fingerprint([active.version, next.version, mappings, stale]) };
}
export function publish(token: string, db = getDb(), load = reviewedInputs) {
  return db
    .transaction(() => {
      const plan = preview(db, load);
      check(token === plan.token, "预览已过期，请重新核对变更。");
      check(!plan.blocked.length, "公开条目的来源已改变，请重新审核或先撤下对应条目。");
      writePublication(plan.next, db);
      return plan.next.version;
    })
    .immediate();
}
