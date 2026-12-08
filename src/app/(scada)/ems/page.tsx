import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AnalyticsService } from "@/server/services/analytics.service";
import { EmsWorkspaceClient } from "@/components/ems/ems-workspace";

export const dynamic = "force-dynamic";

export default async function EmsPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const initialData = await AnalyticsService.getEmsOverview();
  const canControl =
    session.role === "PLANT_DIRECTOR" || session.role === "CONTROL_ENGINEER";

  return <EmsWorkspaceClient initialData={initialData} canControl={canControl} />;
}
