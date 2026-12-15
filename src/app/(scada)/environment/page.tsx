import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AnalyticsService } from "@/server/services/analytics.service";
import { plantEngine } from "@/server/engine/plant-engine";
import { EnvironmentWorkspaceClient } from "@/components/environment/environment-workspace";

export const dynamic = "force-dynamic";

export default async function EnvironmentPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  await plantEngine.ensureInitialized();
  const [initialHistory, initialSnapshot] = await Promise.all([
    AnalyticsService.getEnvironmentHistory({ range: "24h", deviceCode: "ALL" }),
    Promise.resolve(plantEngine.getSnapshot()),
  ]);

  return (
    <EnvironmentWorkspaceClient
      initialHistory={initialHistory}
      initialSnapshot={initialSnapshot}
      canControl={session.role === "PLANT_DIRECTOR" || session.role === "CONTROL_ENGINEER"}
    />
  );
}
