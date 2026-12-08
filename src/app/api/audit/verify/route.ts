import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { handleApiError, requireRoles } from "@/lib/rbac";
import { appendSignedAuditLog, verifyLedgerIntegrity } from "@/server/services/ledger.service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const session = await requireRoles(["PLANT_DIRECTOR", "SAFETY_AUDITOR"]);
    const report = await verifyLedgerIntegrity();

    await appendSignedAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: "LEDGER_INTEGRITY_VERIFIED",
      targetDeviceCode: "SHA256_LEDGER",
      newStateJson: JSON.stringify({
        valid: report.valid,
        auditValid: report.auditChain.validCount,
        envValid: report.envChain.validCount,
      }),
      source: "OPERATOR_HMI",
      ipAddress: getClientIp(req),
      severity: report.valid ? "INFO" : "CRITICAL",
    });

    return NextResponse.json({ report });
  } catch (error) {
    return handleApiError(error);
  }
}
