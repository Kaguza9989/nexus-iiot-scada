import { NextResponse } from "next/server";
import { handleApiError, requireAuth } from "@/lib/rbac";
import { AnalyticsService } from "@/server/services/analytics.service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAuth();
    const diagnostics = await AnalyticsService.getRootCauseDiagnostics();
    return NextResponse.json(diagnostics);
  } catch (error) {
    return handleApiError(error);
  }
}
