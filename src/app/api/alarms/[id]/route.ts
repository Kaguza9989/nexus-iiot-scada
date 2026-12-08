import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireRoles } from "@/lib/rbac";
import { alarmActionSchema } from "@/lib/validations";
import { plantEngine } from "@/server/engine/plant-engine";
import { appendSignedAuditLog } from "@/server/services/ledger.service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(["PLANT_DIRECTOR", "CONTROL_ENGINEER"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = alarmActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Trạng thái ISA-18.2 phải là ACK hoặc CLEARED." },
        { status: 400 }
      );
    }

    const now = new Date();
    const cleanNote = parsed.data.ackNote?.trim();
    const alarm = await prisma.alarmEvent.update({
      where: { id },
      data: {
        status: parsed.data.status,
        acknowledgedBy: `${session.fullName} (${session.email})`,
        acknowledgedAt: now,
        ...(cleanNote ? { ackNote: cleanNote } : {}),
        ...(parsed.data.status === "CLEARED" ? { resolvedAt: now } : {}),
      },
    });

    await appendSignedAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: parsed.data.status === "ACK" ? "ISA182_ALARM_ACK" : "ISA182_ALARM_CLEARED",
      targetDeviceCode: alarm.deviceCode,
      newStateJson: JSON.stringify({
        alarmId: alarm.id,
        status: parsed.data.status,
        ackNote: cleanNote || "",
      }),
      source: "OPERATOR_HMI",
      ipAddress: getClientIp(req),
      severity: "INFO",
    });

    await plantEngine.reloadAlarms();
    return NextResponse.json({ alarm });
  } catch (error) {
    return handleApiError(error);
  }
}
