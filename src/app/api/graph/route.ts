import { readPublication } from "@/db/store";
import { publicSnapshot } from "@/domain/graph";
import { views } from "@/domain/registry";

export const dynamic = "force-dynamic";

export function GET() {
  const graph = readPublication();
  return Response.json(
    {
      publicationVersion: graph.version,
      nodes: graph.nodes.map((node) => ({
        id: node.id,
        type: node.type,
        title: node.title,
        summary: node.summary,
        role: node.role,
        outcome: node.outcome,
        status: node.status,
        timeStart: node.timeStart,
        timeEnd: node.timeEnd,
        scale: node.scale,
        importance: node.importance,
        centrality: node.centrality,
        primaryUrl: node.primaryUrl,
        exitLinks: node.exitLinks,
        categoryIds: node.categoryIds,
        source: publicSnapshot(node.sourceSnapshot, node.sourcePrivate),
      })),
      edges: graph.edges,
      views: views.map((view) => ({
        id: view.id,
        name: view.name,
        question: view.question,
        kind: view.kind,
      })),
    },
    { headers: { "Cache-Control": "no-store", "X-Publication-Version": graph.version } },
  );
}
