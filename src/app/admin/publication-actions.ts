"use server";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/session";
import { projectDraft } from "@/domain/project-draft";
import { getDb, setVisibility, listNodes, createResumeDraft, draftPublication } from "@/db/store";
import { importApproved, publish, ReviewError } from "@/db/release";
import { runLocalCorpus } from "@/agents/run-local";
import { fingerprint } from "@/domain/publication";
async function authorize() {
  if (!(await isAdmin())) redirect("/admin/login");
}
function finish(message: string): never {
  revalidatePath("/", "layout");
  redirect("/admin/publish?notice=" + encodeURIComponent(message));
}
export async function addProjectSource(form: FormData) {
  await authorize();
  const text = String(form.get("text") || "")
    .replaceAll("\r\n", "\n")
    .trim();
  if (!/^# [^\n]+\n+[^#\s]/.test(text) || text.length > 50000) redirect("/admin/corpus?notice=format");
  const dir = path.join(process.cwd(), "data", "material-text");
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, "project-" + randomUUID() + ".md");
  const tmp = target + ".tmp";
  fs.writeFileSync(tmp, text, { flag: "wx", mode: 0o600 });
  fs.renameSync(tmp, target);
  runLocalCorpus();
  revalidatePath("/admin/corpus");
  redirect("/admin/corpus?notice=ran");
}
export async function importSelection(form: FormData) {
  await authorize();
  let count;
  try {
    count = importApproved(getDb(), form);
  } catch (e) {
    if (e instanceof ReviewError) finish(e.message);
    throw e;
  }
  finish("已录入 " + count + " 项。新节点默认个人可见，勾选公开范围后再预览。");
}
export async function stage(form: FormData) {
  await authorize();
  const db = getDb();
  const success = db
    .transaction(() => {
      const nodes = listNodes();
      if (form.get("token") !== fingerprint(nodes)) return false;
      const selected = new Set(form.getAll("public").map(String));
      for (const node of nodes) {
        if (node.sourcePrivate) continue;
        if (node.type === "contribution" && node.contributionReview !== "owner_confirmed") continue;
        const visibility = selected.has(node.id) ? "public" : "personal";
        if (visibility !== node.visibility) setVisibility(node.id, visibility, db);
      }
      return true;
    })
    .immediate();
  finish(success ? "已更新待发布范围，请核对简历选材及预览。" : "节点已变更，请重新选择。");
}
export async function publishSelection(form: FormData) {
  await authorize();
  let version;
  try {
    version = publish(String(form.get("token") || ""));
  } catch (e) {
    if (e instanceof ReviewError) finish(e.message);
    throw e;
  }
  finish("已发布 " + version);
}

export async function prepareProjectDraft(form: FormData) {
  await authorize();
  const db = getDb();
  const draftId = db
    .transaction(() => {
      const input = projectDraft(draftPublication(db), String(form.get("nodeId")), String(form.get("targetRole")));
      return input ? createResumeDraft(input, db) : null;
    })
    .immediate();
  if (!draftId) redirect("/admin/resume?notice=ineligible");
  redirect("/admin/resume/drafts/" + draftId + "/preview");
}
