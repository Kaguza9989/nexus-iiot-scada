import { NextResponse, type NextRequest } from "next/server";
import { handleApiError, requireAuth } from "@/lib/rbac";
import { AnalyticsService } from "@/server/services/analytics.service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireAuth();
    const sp = req.nextUrl.searchParams;
    const range = sp.get("range") || "24h";
    const from = sp.get("from") || undefined;
    const to = sp.get("to") || undefined;
    const deviceCode = sp.get("deviceCode") || "ALL";

    const data = await AnalyticsService.getEnvironmentHistory({
      range,
      from,
      to,
      deviceCode,
    });
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
