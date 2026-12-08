import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { plantEngine } from "@/server/engine/plant-engine";
import { MesWorkspaceClient } from "@/components/mes/mes-workspace";

export const dynamic = "force-dynamic";

export default async function MesPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  await plantEngine.ensureInitialized();
  const [batches, snapshot] = await Promise.all([
    prisma.batchOrder.findMany({ orderBy: { startedAt: "desc" }, take: 25 }),
    Promise.resolve(plantEngine.getSnapshot()),
  ]);

  const canControl =
    session.role === "PLANT_DIRECTOR" || session.role === "CONTROL_ENGINEER";

  return (
    <MesWorkspaceClient
      initialBatches={batches}
      initialActiveBatch={snapshot.activeBatch}
      canControl={canControl}
    />
  );
}
