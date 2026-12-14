import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { handleApiError, requireAuth } from "@/lib/rbac";
import { AnalyticsService } from "@/server/services/analytics.service";
import { appendSignedAuditLog } from "@/server/services/ledger.service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth();
    const sp = req.nextUrl.searchParams;
    const range = sp.get("range") || "24h";
    const from = sp.get("from") || undefined;
    const to = sp.get("to") || undefined;
    const deviceCode = sp.get("deviceCode") || "ALL";

    const csv = await AnalyticsService.generateEnvironmentCsv({
      range,
      from,
      to,
      deviceCode,
    });

    await appendSignedAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: "ENV_HISTORY_CSV_EXPORTED",
      targetDeviceCode: deviceCode,
      source: "OPERATOR_HMI",
      ipAddress: getClientIp(req),
      severity: "INFO",
    });

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="nexus-environment-${deviceCode.toLowerCase()}.csv"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
