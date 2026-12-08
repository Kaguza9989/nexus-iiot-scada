import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AnalyticsService } from "@/server/services/analytics.service";
import { PredictiveAnalyticsClient } from "@/components/analytics/predictive-client";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const initialData = await AnalyticsService.getPredictiveAndTelemetry();
  return <PredictiveAnalyticsClient initialData={initialData} />;
}
