import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireRoles } from "@/lib/rbac";
import { toggleRuleSchema } from "@/lib/validations";
import { plantEngine } from "@/server/engine/plant-engine";
import { appendSignedAuditLog } from "@/server/services/ledger.service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(["PLANT_DIRECTOR", "CONTROL_ENGINEER"]);
    const { id } = await context.params;
    const ip = getClientIp(req);
    const body = await req.json();
    const parsed = toggleRuleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
    }

    const rule = await prisma.automationRule.update({
      where: { id },
      data: { enabled: parsed.data.enabled },
    });

    await appendSignedAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: parsed.data.enabled ? "RULE_ENABLED" : "RULE_DISABLED",
      targetDeviceCode: rule.sourceDeviceCode,
      newStateJson: JSON.stringify({ ruleId: rule.id, enabled: rule.enabled }),
      source: "OPERATOR_HMI",
      ipAddress: ip,
      severity: "INFO",
    });

    await plantEngine.reloadRules();
    return NextResponse.json({ rule });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(["PLANT_DIRECTOR", "CONTROL_ENGINEER"]);
    const { id } = await context.params;
    const ip = getClientIp(req);

    const rule = await prisma.automationRule.delete({ where: { id } });

    await appendSignedAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: "RULE_DELETED",
      targetDeviceCode: rule.sourceDeviceCode,
      newStateJson: JSON.stringify({ ruleId: rule.id, name: rule.name }),
      source: "OPERATOR_HMI",
      ipAddress: ip,
      severity: "WARN",
    });

    await plantEngine.reloadRules();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
