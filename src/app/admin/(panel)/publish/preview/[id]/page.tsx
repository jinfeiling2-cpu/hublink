import { isAdmin } from "@/lib/session";
import { notFound, redirect } from "next/navigation";
import { draftPublication, getDb } from "@/db/store";
import { projectModel } from "@/domain/project";
import { Showcase } from "@/components/showcase/project";

export default async function Preview({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) redirect("/admin/login");
  const { id } = await params;
  const db = getDb();
  const model = projectModel(db.transaction(() => draftPublication(db))(), id);
  if (!model) notFound();
  return (
    <>
      <p className="bg-amber-100 py-2 text-center text-amber-950">管理员预览 · 版本 {model.version}</p>
      <Showcase model={model} />
    </>
  );
}
