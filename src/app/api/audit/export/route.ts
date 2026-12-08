import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAuth } from "@/lib/rbac";
import { AnalyticsService } from "@/server/services/analytics.service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth();
    const ip = getClientIp(req);
    const csv = await AnalyticsService.generateAuditAndEsgCsv();

    await prisma.controlAuditLog.create({
      data: {
        actorId: session.userId,
        actorEmail: session.email,
        actorRole: session.role,
        action: "ESG_AUDIT_CSV_EXPORTED",
        source: "OPERATOR_HMI",
        ipAddress: ip,
        severity: "INFO",
      },
    });

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="nexus-scada-esg-audit.csv"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
