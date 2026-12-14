import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { handleApiError, requireRoles } from "@/lib/rbac";
import { tamperTestSchema } from "@/lib/validations";
import { restoreTamperedBlock, simulateTamper } from "@/server/services/blockchain.service";
import { appendSignedAuditLog } from "@/server/services/ledger.service";

export async function POST(req: NextRequest) {
  try {
    const session = await requireRoles([
      "PLANT_DIRECTOR",
      "CONTROL_ENGINEER",
      "SAFETY_AUDITOR",
    ]);
    const body = await req.json();
    const parsed = tamperTestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Yêu cầu kiểm định không hợp lệ." },
        { status: 400 }
      );
    }

    const chain =
      parsed.data.action === "TAMPER"
        ? await simulateTamper(parsed.data.blockId)
        : await restoreTamperedBlock(parsed.data.blockId);

    await appendSignedAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action:
        parsed.data.action === "TAMPER"
          ? "BLOCKCHAIN_TAMPER_SIMULATED"
          : "BLOCKCHAIN_BLOCK_RESTORED",
      targetDeviceCode: parsed.data.blockId,
      source: "OPERATOR_HMI",
      ipAddress: getClientIp(req),
      severity: parsed.data.action === "TAMPER" ? "WARN" : "INFO",
    });

    return NextResponse.json({ chain });
  } catch (error) {
    return handleApiError(error);
  }
}
