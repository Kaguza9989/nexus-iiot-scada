import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AnalyticsService } from "@/server/services/analytics.service";
import { AuditEsgClient } from "@/components/audit/audit-esg-client";

export const dynamic = "force-dynamic";

export default async function AuditPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const [esg, logs, envLedger, latestHandover] = await Promise.all([
    AnalyticsService.getEsgQcvnReport(),
    prisma.controlAuditLog.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.environmentalLedger.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.shiftHandover.findFirst({ orderBy: { signedAt: "desc" } }),
  ]);

  return (
    <AuditEsgClient
      esg={esg}
      logs={logs}
      envLedger={envLedger}
      latestHandover={latestHandover}
      userRole={session.role}
    />
  );
}
