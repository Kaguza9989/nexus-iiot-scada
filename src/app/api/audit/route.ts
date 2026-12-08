import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAuth } from "@/lib/rbac";
import { AnalyticsService } from "@/server/services/analytics.service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAuth();
    const [logs, esg] = await Promise.all([
      prisma.controlAuditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 120,
      }),
      AnalyticsService.getEsgQcvnReport(),
    ]);
    return NextResponse.json({ logs, esg });
  } catch (error) {
    return handleApiError(error);
  }
}
