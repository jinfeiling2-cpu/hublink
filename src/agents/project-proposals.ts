import type { CorpusDocument } from "./ingest";
import type { GraphProposal } from "./schemas";
import { scanPrivacy } from "./privacy";
import { createHash } from "node:crypto";

// Only documents deliberately marked as projects enter this workflow.
export function projectProposals(documents: CorpusDocument[]): GraphProposal[] {
  const result: GraphProposal[] = [];
  for (const doc of documents) {
    if (!doc.title.startsWith("project-")) continue;
    const parts = new Map<string, typeof doc.chunks>();
    for (const chunk of doc.chunks) {
      const heading = JSON.stringify(chunk.sectionPath.slice(1));
      if (!parts.has(heading)) parts.set(heading, []);
      parts.get(heading)!.push(chunk);
    }
    const title = doc.chunks[0]?.sectionPath[0];
    if (!title || !parts.has("[]")) continue;
    const projectId = "project." + doc.id;
    const idFor = (path: string[]) =>
      path.length
        ? projectId + "." + createHash("sha256").update(JSON.stringify(path)).digest("hex").slice(0, 16)
        : projectId;
    for (const chunks of parts.values()) {
      const path = chunks[0].sectionPath.slice(1);
      const heading = path.at(-1) ?? "";
      const candidateId = idFor(path);
      const ancestor = path.slice(0, -1);
      while (ancestor.length && !parts.has(JSON.stringify(ancestor))) ancestor.pop();
      const parent = idFor(ancestor);
      const evidence = chunks.map((chunk) => ({
        sourceType: "document" as const,
        sourceId: doc.id,
        chunkId: chunk.id,
        excerpt: chunk.text,
        contentHash: doc.contentHash,
        startOffset: chunk.startOffset,
        endOffset: chunk.endOffset,
      }));
      const content = chunks.map((chunk) => chunk.text).join("\n\n");
      const meta = {
        reviewStatus: "candidate" as const,
        confidence: 0.5,
        sourceDocumentIds: [doc.id],
        claimIds: doc.claims
          .filter((c) => c.chunkIds.some((id) => chunks.some((chunk) => chunk.id === id)))
          .map((c) => c.id),
        evidence,
      };
      const contribution = /^贡献[：:]/.test(heading);
      const type = !heading
        ? "project"
        : contribution
          ? "contribution"
          : /^步骤[：:]/.test(heading)
            ? "flow"
            : /^决策[：:]/.test(heading)
              ? "decision"
              : /^成果[：:]/.test(heading)
                ? "entry"
                : "part";
      const flagged =
        scanPrivacy(chunks.map((c) => ({ ...c, text: [heading || title, c.text].join("\n") }))).length > 0;
      result.push({
        ...meta,
        kind: "node",
        candidateId,
        id: "node." + candidateId,
        rationale: flagged
          ? "检测到可能的个人信息，请先改写公开文案。"
          : "根据项目文档的标题和段落整理，需核对原文与公开范围。",
        payload: {
          type,
          title: flagged ? "待改写标题" : (heading || title).slice(0, 120),
          summary: flagged ? "" : content.slice(0, 400),
          body: flagged || content.length <= 400 ? "" : content.slice(0, 8000),
          role: "",
          outcome: "",
          status: "",
          timeStart: null,
          timeEnd: null,
          visibility: "personal",
          primaryUrl: "",
          exitLinks: [],
          categoryIds: [],
          scale: 0.5,
          importance: heading ? 0.55 : 0.9,
          centrality: 0.5,
        },
      });
      if (!heading) continue;
      const edgeType = contribution
        ? "contribution_to"
        : type === "flow"
          ? "step"
          : type === "entry"
            ? "produced"
            : "contains";
      result.push({
        ...meta,
        id: "edge." + candidateId,
        candidateId: "link." + candidateId,
        kind: "edge",
        rationale: "由项目文档中的章节归属生成，需独立审核。",
        payload: {
          sourceCandidateId: contribution ? candidateId : parent,
          targetCandidateId: contribution ? projectId : candidateId,
          type: edgeType,
          label: "",
          strength: 0.5,
          sortOrder: chunks[0].ordinal,
        },
      });
    }
  }
  return result;
}
