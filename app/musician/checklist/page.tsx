import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session.server";
import { getMyActsDb } from "@/lib/db/acts";
import { getPrepTemplatesDb } from "@/lib/db/prepTasks";
import { ChecklistClient } from "./ChecklistClient";

export default async function ChecklistPage() {
  if (!await getCurrentUser()) redirect("/login");
  const [templates, acts] = await Promise.all([getPrepTemplatesDb(), getMyActsDb()]);
  return <ChecklistClient initialTemplates={templates} acts={acts} />;
}
