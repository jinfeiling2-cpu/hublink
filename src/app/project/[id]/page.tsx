import { notFound } from "next/navigation";
import { readPublication } from "@/db/store";
import { projectModel } from "@/domain/project";
import { Showcase } from "@/components/showcase/project";

export const dynamic = "force-dynamic";
export default async function ProjectCasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const model = projectModel(readPublication(), id);
  if (!model) notFound();
  return <Showcase model={model} />;
}
