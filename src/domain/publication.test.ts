import assert from "node:assert/strict";
import test from "node:test";
import { ensureHublinkSeed } from "@/db/ensure-hublink";
import Database from "better-sqlite3";
import { splitChunks, type CorpusDocument } from "@/agents/ingest";
import { projectProposals } from "@/agents/project-proposals";
import {
  ensureSchema,
  draftPublication,
  readPublication,
  writePublication,
  setVisibility,
  listNodes,
  updateNode,
  setContributionParent,
} from "@/db/store";
import { importApproved, planImport, preview, publish } from "@/db/release";
import { buildPublicContext } from "./public-context";
import { projectDraft, directions } from "./project-draft";
import { projectModel } from "./project";

function example() {
  const db = new Database(":memory:");
  db.pragma("foreign_keys=ON");
  ensureSchema(db);
  writePublication(draftPublication(db), db);
  const text = "# 海图\n航行轨迹可视化\n\n## 地图\n离线绘制\n\n## 贡献：轨迹压缩\n设计轨迹压缩模块。";
  const doc = {
    title: "project-demo",
    id: "doc-test",
    text,
    chunks: splitChunks(text, "doc-test"),
    contentHash: "private-test-hash",
    claims: [],
  } as unknown as CorpusDocument;
  const proposals = projectProposals([doc]);
  for (const p of proposals) p.reviewStatus = "approved";
  const load = () => proposals;
  function form() {
    const plan = planImport(db, load());
    const data = new FormData();
    data.set("token", plan.token);
    for (const p of plan.pending) data.append("selected", p.id);
    return data;
  }
  return { db, proposals, load, form };
}

test("approved document → graph → published project, résumé and AI → withdrawal", (t) => {
  const { db, load, form, proposals } = example();
  t.after(() => db.close());
  assert.equal(importApproved(db, form(), load), 5);
  assert.equal(planImport(db, proposals).pending.length, 0);
  const nodes = listNodes("all", db);
  assert.ok(nodes.every((n) => n.visibility === "personal"));
  const project = nodes.find((n) => n.type === "project")!;
  const contribution = nodes.find((n) => n.type === "contribution")!;
  assert.throws(() => setVisibility(contribution.id, "public", db));
  setVisibility(project.id, "public", db);
  const first = preview(db, load);
  assert.equal(first.next.nodes.length, 1);
  assert.equal(first.next.edges.length, 0);
  setContributionParent(contribution.id, project.id, db);
  assert.equal(planImport(db, load()).pending.length, 0);
  updateNode(contribution.id, { ...contribution, contributionReview: "owner_confirmed" }, db);
  for (const n of nodes) setVisibility(n.id, "public", db);
  db.prepare("INSERT INTO resume_projection(node_id,position,selected,reviewed_at) VALUES(?,1,1,'now')").run(
    project.id,
  );
  assert.throws(() => publish(first.token, db, load), /预览已过期/);
  assert.equal(readPublication(db).nodes.length, 0);
  const version = publish(preview(db, load).token, db, load);
  const active = readPublication(db);
  const model = projectModel(active, project.id)!;
  assert.equal(model.nodes.length, 3);
  assert.equal(model.edges.length, 2);
  assert.equal(model.version, version);
  for (const target of directions) {
    const draft = projectDraft(active, project.id, target)!;
    assert.equal(draft.content.entries[0].contributions[0].sourceNodeId, contribution.id);
    assert.equal(draft.targetRole, target);
  }
  const context = buildPublicContext(active.nodes, active.edges, "https://example.org", active);
  assert.equal(context.publicationVersion, version);
  assert.match(JSON.stringify(context.resume.projects), /设计轨迹压缩模块/);
  assert.doesNotMatch(JSON.stringify([active, context]), /private-test-hash|doc-test/);
  proposals[0].reviewStatus = "rejected";
  const blocked = preview(db, load);
  assert.throws(() => publish(blocked.token, db, load), /来源已改变/);
  setVisibility(project.id, "personal", db);
  publish(preview(db, load).token, db, load);
  const after = readPublication(db);
  assert.equal(projectModel(after, project.id), null);
  assert.equal(after.edges.length, 0);
  assert.ok(!after.nodes.some((n) => n.id === contribution.id));
  assert.ok(!after.resume.projects.some((p) => p.id === project.id));
});

test("a dangling relationship rolls back all writes, and a changed approval invalidates the import", (t) => {
  const { db, load, form, proposals } = example();
  t.after(() => db.close());
  const data = form();
  const edge = proposals.find((p) => p.kind === "edge" && p.payload.type === "contains");
  if (edge?.kind !== "edge") assert.fail();
  edge.payload.targetCandidateId = "missing";
  assert.throws(() => importApproved(db, data, load), /已有变化/);
  assert.throws(() => importApproved(db, form(), load), /连接两端/);
  assert.equal(listNodes("all", db).length, 0);
  assert.equal(planImport(db, load()).rows.length, 0);
});

test("nested modules preserve ancestry, with public outputs attached to the selected CV project", (t) => {
  const { db, form, load, proposals } = example();
  t.after(() => db.close());
  const text = "# 图册\n绘制地图。\n## 前端\n浏览器端。\n### 交互\nCanvas 绘制。\n## 成果：原型\n完成离线原型。";
  const doc = {
    title: "project-demo",
    id: "doc-other",
    text,
    chunks: splitChunks(text, "doc-other"),
    contentHash: "test-hash",
    claims: [],
  } as unknown as CorpusDocument;
  proposals.splice(0, proposals.length, ...projectProposals([doc]));
  for (const p of proposals) p.reviewStatus = "approved";
  importApproved(db, form(), load);
  const nodes = listNodes("all", db);
  const root = nodes.find((n) => n.type === "project")!;
  for (const n of nodes) setVisibility(n.id, "public", db);
  db.prepare("INSERT INTO resume_projection(node_id,position,selected,reviewed_at) VALUES(?,1,1,'now')").run(
    root.id,
  );
  const next = preview(db, load).next;
  const model = projectModel(next, root.id)!;
  assert.ok(model.edges.some(([a, b]) => model.nodes[a].title === "前端" && model.nodes[b].title === "交互"));
  assert.match(JSON.stringify(next.resume.projects), /完成离线原型/);
  assert.match(projectDraft(next, root.id, "可视化与系统设计")!.content.entries[0].summary, /Canvas/);
});

test("upgrade keeps user edits and removals, while private sources never enter the snapshot", (t) => {
  const { db } = example();
  t.after(() => db.close());
  ensureHublinkSeed(db);
  const nodes = listNodes("all", db);
  const root = nodes.find((n) => n.id === "hublink")!;
  updateNode(root.id, { ...root, summary: "保留此手写简介" }, db);
  db.prepare("UPDATE meta SET value='repo-modules' WHERE key='hublink_seed'").run();
  db.prepare("INSERT INTO removed_seeds VALUES ('hublink.lib.session')").run();
  db.prepare("DELETE FROM nodes WHERE id='hublink.lib.session'").run();
  db.prepare("UPDATE nodes SET source_private=1,body='PRIVATE SOURCE' WHERE id='hublink.lib.github'").run();
  ensureHublinkSeed(db);
  const next = draftPublication(db);
  const model = projectModel(next, "hublink")!;
  assert.equal(model.nodes[0].summary, "保留此手写简介");
  assert.ok(!model.nodes.some((n) => n.id === "hublink.lib.session"));
  assert.ok(!model.nodes.some((n) => n.id === "hublink.lib.github"));
  assert.doesNotMatch(JSON.stringify(next), /PRIVATE SOURCE/);
  assert.ok(model.history.every((item) => item.date !== "2026-10"));
  assert.equal(readPublication(db).nodes.length, 0);
});
