import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAuth, requireRoles } from "@/lib/rbac";
import { createRuleSchema } from "@/lib/validations";
import { plantEngine } from "@/server/engine/plant-engine";
import { appendSignedAuditLog } from "@/server/services/ledger.service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAuth();
    const rules = await prisma.automationRule.findMany({
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ rules });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireRoles(["PLANT_DIRECTOR", "CONTROL_ENGINEER"]);
    const ip = getClientIp(req);
    const body = await req.json();
    const parsed = createRuleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Cấu hình luật không hợp lệ." },
        { status: 400 }
      );
    }

    const rule = await prisma.automationRule.create({
      data: {
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        sourceDeviceCode: parsed.data.sourceDeviceCode,
        metricKey: parsed.data.metricKey,
        operator: parsed.data.operator,
        threshold: parsed.data.threshold,
        targetDeviceCode: parsed.data.targetDeviceCode,
        targetAction: parsed.data.targetAction,
        severity: parsed.data.severity,
        cooldownSec: parsed.data.cooldownSec,
        createdById: session.userId,
      },
    });

    await appendSignedAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: "AUTOMATION_RULE_CREATED",
      targetDeviceCode: rule.sourceDeviceCode,
      newStateJson: JSON.stringify(rule),
      source: "OPERATOR_HMI",
      ipAddress: ip,
      severity: "INFO",
    });

    await plantEngine.reloadRules();
    return NextResponse.json({ rule }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
