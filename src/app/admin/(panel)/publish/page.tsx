import Link from "next/link";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/session";
import { getDb } from "@/db/store";
import { preview, planImport, reviewedInputs } from "@/db/release";
import { fingerprint } from "@/domain/publication";
import { nodeTypeById } from "@/domain/registry";
import { importSelection, publishSelection, stage } from "../../publication-actions";
import { MergeFields } from "./merge-fields";

export const dynamic = "force-dynamic";
const box = "grid gap-4 rounded-2xl border border-border p-5";
const button = "w-fit rounded-full bg-primary px-5 py-2 text-primary-foreground disabled:opacity-40";
export default async function PublishPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  if (!(await isAdmin())) redirect("/admin/login");
  const { notice } = await searchParams;
  const db = getDb();
  const candidates = reviewedInputs();
  const { plan, release } = db.transaction(() => ({
    plan: planImport(db, candidates),
    release: preview(db, () => candidates),
  }))();
  const { active, next, blocked, stale } = release;
  const { nodes, pending, rows } = plan;
  const title = (id: string) =>
    nodes.find((n) => n.id === id)?.title ?? active.nodes.find((n) => n.id === id)?.title ?? id;
  const proposed = (id: string) => {
    const p = candidates.find((n) => n.candidateId === id);
    return p?.kind === "node" ? p.payload.title : id;
  };
  const changes = next.nodes.filter(
    (n) => fingerprint(n) !== fingerprint(active.nodes.find((a) => a.id === n.id) ?? null),
  );
  const removed = active.nodes.filter((n) => !next.nodes.some((a) => a.id === n.id));
  const changedEdges = next.edges.filter(
    (n) => fingerprint(n) !== fingerprint(active.edges.find((a) => a.id === n.id) ?? null),
  );
  const removedEdges = active.edges.filter((n) => !next.edges.some((a) => a.id === n.id));
  return (
    <main className="mx-auto grid max-w-5xl gap-6 px-4 py-9">
      <h1 className="text-3xl font-semibold">录入与发布</h1>
      <p>
        当前在线版本 {active.version} · {active.nodes.length} 个节点 · {active.edges.length} 条连接
      </p>
      {notice && (
        <p role="status" className="rounded bg-muted p-3">
          {notice}
        </p>
      )}
      <section className={box}>
        <h2 className="text-xl font-semibold">1　录入已批准的候选</h2>
        <Link className="underline" href="/admin/corpus">
          添加项目材料与核对候选 →
        </Link>
        {pending.length ? (
          <form action={importSelection} className="grid gap-4">
            <input type="hidden" name="token" value={plan.token} />
            {pending.map((p) => {
              const mapped = rows.find((r) => r.candidate_id === p.candidateId);
              return (
                <article key={p.id} className="border-t pt-3 grid gap-2">
                  <label>
                    <input type="checkbox" name="selected" value={p.id} defaultChecked />{" "}
                    {p.kind === "node"
                      ? p.payload.title
                      : proposed(p.payload.sourceCandidateId) + " → " + proposed(p.payload.targetCandidateId)}{" "}
                    · {p.payload.type}
                  </label>
                  {p.kind === "node" ? (
                    <MergeFields
                      id={p.id}
                      existingId={mapped?.record_id}
                      incoming={p.payload}
                      options={nodes
                        .filter((n) => n.type === p.payload.type)
                        .map(({ id, title, summary, body }) => ({ id, title, summary, body }))}
                    />
                  ) : (
                    <p>{p.payload.label}</p>
                  )}
                </article>
              );
            })}
            <button className={button}>录入所选条目</button>
          </form>
        ) : (
          <p>没有等待录入的已批准候选。</p>
        )}
        <details>
          <summary>来源追踪 · {rows.length} 项</summary>
          {rows.map((r) => (
            <div className="py-2" key={r.candidate_id}>
              {title(r.record_id)} · {r.imported_at}
              <pre className="whitespace-pre-wrap break-all text-xs">
                {JSON.stringify(JSON.parse(r.provenance), null, 2)}
              </pre>
            </div>
          ))}
        </details>
      </section>
      <form action={stage} className={box}>
        <h2 className="text-xl font-semibold">2　选择公开范围</h2>
        <p>
          取消勾选也会移除简历选材。选入简历的项目同时收录直接关联的公开成果与已确认的公开贡献。个人贡献须在节点页确认归属。公开连接随两端一起生效。
        </p>
        <input type="hidden" name="token" value={fingerprint(nodes)} />
        <div className="grid gap-2 sm:grid-cols-2">
          {nodes.map((n) => (
            <div key={n.id} className="flex items-center justify-between gap-2">
              <label>
                <input
                  name="public"
                  type="checkbox"
                  value={n.id}
                  defaultChecked={!n.sourcePrivate && n.visibility === "public"}
                  disabled={
                    n.sourcePrivate || (n.type === "contribution" && n.contributionReview !== "owner_confirmed")
                  }
                />{" "}
                {n.title} {n.sourcePrivate && "（私人来源）"} <small>{nodeTypeById(n.type)?.label}</small>
              </label>
              <Link className="underline" href={"/admin/nodes/" + encodeURIComponent(n.id)}>
                编辑
              </Link>
            </div>
          ))}
        </div>
        <button className={button}>保存待发布范围</button>
        <Link className="underline" href="/admin/resume">
          选择简历项目与顺序 →
        </Link>
      </form>
      <section className={box}>
        <h2 className="text-xl font-semibold">3　核对公开预览</h2>
        <p>
          {next.nodes.length} 个节点 · {next.edges.length} 条关系 · {next.resume.projects.length} 个简历项目
        </p>
        {stale.length > 0 && (
          <p role="alert" className="text-amber-800">
            来源已改变或审核已撤销，共 {stale.length} 项。其中 {blocked.length}{" "}
            项仍在发布范围，需要重新审核并录入，或撤下相应节点和连接。
            {blocked.map((r) => title(r.record_id)).join("、")}
          </p>
        )}
        <p>
          新增或修改　{changes.map((n) => n.title).join("、") || "无"}
          <br />
          撤下　{removed.map((n) => n.title).join("、") || "无"}
        </p>
        {changes.map((n) => (
          <details key={n.id}>
            <summary>{n.title} · 公开字段</summary>
            <pre className="whitespace-pre-wrap break-all">{JSON.stringify(n, null, 2)}</pre>
          </details>
        ))}
        {changedEdges.map((e) => (
          <p key={e.id}>
            增改关系　{title(e.sourceId)} → {title(e.targetId)} · {e.type} {e.label}
          </p>
        ))}
        {removedEdges.map((e) => (
          <p key={e.id}>
            移除关系　{title(e.sourceId)} → {title(e.targetId)}
          </p>
        ))}
        <div className="flex flex-wrap gap-4">
          {next.nodes
            .filter((n) => n.type === "project")
            .map((n) => (
              <Link
                key={n.id}
                target="_blank"
                className="underline"
                href={"/admin/publish/preview/" + encodeURIComponent(n.id)}
              >
                预览 {n.title} ↗
              </Link>
            ))}
        </div>
        <h3 className="font-semibold">简历与 AI 共用选材</h3>
        {next.resume.projects.map((p, i) => (
          <article key={i}>
            <strong>
              {p.title} {p.meta} {p.date}
            </strong>
            {p.body.map((line, j) => (
              <p key={j}>{line}</p>
            ))}
          </article>
        ))}
        <details>
          <summary>完整发布数据 · {next.version}</summary>
          <pre className="whitespace-pre-wrap break-all text-xs">{JSON.stringify(next, null, 2)}</pre>
        </details>
        <form action={publishSelection}>
          <input type="hidden" name="token" value={release.token} />
          <button disabled={!!blocked.length || next.version === active.version} className={button}>
            发布此版本
          </button>
        </form>
      </section>
    </main>
  );
}
