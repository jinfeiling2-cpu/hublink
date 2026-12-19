import type Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { hublinkEdges, hublinkNodes } from "@/content/hublink";
import type { NodeInput } from "@/domain/types";

const createdAt = "2026-10-20T00:00:00.000Z";
const seedRevision = "publication-v1";

export function ensureHublinkSeed(db: Database.Database) {
  const removed = db.prepare("SELECT 1 FROM removed_seeds WHERE id=?");
  const hasNode = db.prepare("SELECT 1 AS ok FROM nodes WHERE id = ?");
  const hasEdge = db.prepare("SELECT 1 AS ok FROM edges WHERE id = ?");
  const insertNode = db.prepare(
    `INSERT INTO nodes (
      id, type, title, summary, body, role, outcome, status, time_start, time_end,
      scale, importance, centrality, visibility, primary_url, exit_links,
      source_kind, source_external_id, source_private, source_snapshot, created_at, updated_at
    ) VALUES (
      @id, @type, @title, @summary, @body, @role, @outcome, @status, @timeStart, @timeEnd,
      @scale, @importance, @centrality, @visibility, '', '[]',
      '', '', 0, NULL, @createdAt, @createdAt
    )`,
  );
  const insertCategory = db.prepare("INSERT INTO node_categories (node_id, dimension_id) VALUES (?, ?)");
  const insertEdge = db.prepare(
    `INSERT INTO edges (id, source_id, target_id, type, label, strength, sort_order)
     VALUES (@id, @sourceId, @targetId, @type, '', 0, @sortOrder)`,
  );

  db.pragma("foreign_keys = ON");
  const write = db.transaction(() => {
    db.exec("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    const revision = db.prepare("SELECT value FROM meta WHERE key = 'hublink_seed'").get() as
      { value: string } | undefined;
    if (revision?.value !== seedRevision) {
      // Only refresh original, untouched seed copy during an upgrade.
      const refresh = db.prepare(
        "UPDATE nodes SET summary=?,body=?,outcome=? WHERE id=? AND created_at=? AND updated_at=?",
      );
      for (const item of hublinkNodes) {
        if (
          ["hublink", "hublink.read", "hublink.app.page", "hublink.lib.session", "hublink.canvas"].includes(
            item.id,
          )
        )
          refresh.run(item.summary, item.body, item.outcome, item.id, createdAt, createdAt);
      }
      db.prepare(
        "INSERT INTO meta (key, value) VALUES ('hublink_seed', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      ).run(seedRevision);
    }
    for (const item of hublinkNodes) {
      if (removed.get(item.id) || hasNode.get(item.id)) continue;
      insertNode.run({ ...item, createdAt });
      for (const categoryId of item.categoryIds) insertCategory.run(item.id, categoryId);
    }
    for (const item of hublinkEdges) {
      if (removed.get(item.id) || removed.get(item.sourceId) || removed.get(item.targetId) || hasEdge.get(item.id))
        continue;
      insertEdge.run(item);
    }
  });
  write();
}

const personalCreatedAt = "2026-10-26T00:00:00.000Z";
const personalSeedRevision = "personal-map-2026-10-26-v2";

type LocalGraphNode = NodeInput & {
  id: string;
  sourceKind?: string;
  sourceExternalId?: string;
  sourcePrivate?: boolean;
  primaryUrl?: string;
  sourceSnapshot?: NodeInput["sourceSnapshot"];
};

type LocalGraphEdge = {
  id: string;
  sourceId: string;
  targetId: string;
  type: string;
  label: string;
  strength: number;
  sortOrder: number;
};

/** Insert the first content map without replacing later edits made in the admin. */
export function ensurePersonalSeed(db: Database.Database) {
  const dataDirectory = path.join(process.cwd(), "data");
  const files = ["personal-graph.json", "github-reading-graph.json"]
    .map((name) => path.join(dataDirectory, name))
    .filter((file) => fs.existsSync(file));
  const parsed = files.map(
    (file) => JSON.parse(fs.readFileSync(file, "utf8")) as { nodes?: LocalGraphNode[]; edges?: LocalGraphEdge[] },
  );
  for (let index = 0; index < parsed.length; index++) {
    if (!Array.isArray(parsed[index].nodes) || !Array.isArray(parsed[index].edges)) {
      throw new Error(`${files[index]} must contain node and edge arrays`);
    }
  }
  const nodes = parsed.flatMap((item) => item.nodes ?? []);
  const edges = parsed.flatMap((item) => item.edges ?? []);
  const removed = db.prepare("SELECT 1 FROM removed_seeds WHERE id=?");
  const hasNode = db.prepare("SELECT 1 AS ok FROM nodes WHERE id = ?");
  const hasEdge = db.prepare("SELECT 1 AS ok FROM edges WHERE id = ?");
  const insertNode = db.prepare(
    `INSERT INTO nodes (
      id, type, title, summary, body, role, outcome, status, time_start, time_end,
      scale, importance, centrality, visibility, primary_url, exit_links,
        source_kind, source_external_id, source_private, source_snapshot, created_at, updated_at
    ) VALUES (
      @id, @type, @title, @summary, @body, @role, @outcome, @status, @timeStart, @timeEnd,
        @scale, @importance, @centrality, @visibility, @primaryUrl, '[]',
        @sourceKind, @sourceExternalId, @sourcePrivate, @sourceSnapshot, @createdAt, @createdAt
    )`,
  );
  const insertCategory = db.prepare("INSERT INTO node_categories (node_id, dimension_id) VALUES (?, ?)");
  const insertEdge = db.prepare(
    `INSERT INTO edges (id, source_id, target_id, type, label, strength, sort_order)
     VALUES (@id, @sourceId, @targetId, @type, @label, @strength, @sortOrder)`,
  );

  db.pragma("foreign_keys = ON");
  const write = db.transaction(() => {
    const revision = db.prepare("SELECT value FROM meta WHERE key = 'personal_seed'").get() as
      { value: string } | undefined;
    if (!revision) {
      db.prepare("INSERT INTO meta (key, value) VALUES ('personal_seed', ?)").run(personalSeedRevision);
    } else if (revision.value !== personalSeedRevision) {
      // Seed revisions are additive: keep admin edits and only fill newly authored records.
      db.prepare("UPDATE meta SET value = ? WHERE key = 'personal_seed'").run(personalSeedRevision);
    }
    for (const item of nodes) {
      if (removed.get(item.id) || hasNode.get(item.id)) continue;
      insertNode.run({
        ...item,
        sourceKind: item.sourceKind ?? "",
        sourceExternalId: item.sourceExternalId ?? "",
        sourcePrivate: item.sourcePrivate ? 1 : 0,
        primaryUrl: item.primaryUrl ?? "",
        sourceSnapshot: item.sourceSnapshot ? JSON.stringify(item.sourceSnapshot) : null,
        createdAt: personalCreatedAt,
      });
      for (const categoryId of item.categoryIds) insertCategory.run(item.id, categoryId);
    }
    for (const item of edges) {
      if (removed.get(item.id) || removed.get(item.sourceId) || removed.get(item.targetId) || hasEdge.get(item.id))
        continue;
      insertEdge.run(item);
    }
  });
  write();
}
