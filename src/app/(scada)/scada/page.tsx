import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { plantEngine } from "@/server/engine/plant-engine";
import { ScadaWorkspaceClient } from "@/components/scada/scada-workspace";

export const dynamic = "force-dynamic";

export default async function ScadaPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  await plantEngine.ensureInitialized();
  const initialSnapshot = plantEngine.getSnapshot();

  return <ScadaWorkspaceClient initialSnapshot={initialSnapshot} session={session} />;
}
