import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAuth, requireRoles } from "@/lib/rbac";
import { getCurrentShiftInfo } from "@/lib/utils";
import { shiftHandoverSchema } from "@/lib/validations";
import { plantEngine } from "@/server/engine/plant-engine";
import { appendSignedAuditLog } from "@/server/services/ledger.service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAuth();
    await plantEngine.ensureInitialized();

    const snap = plantEngine.getSnapshot();
    const currentShift = getCurrentShiftInfo();
    const eightHoursAgo = new Date(Date.now() - 8 * 3600 * 1000);

    const [batchesCompleted, handovers] = await Promise.all([
      prisma.batchOrder.count({
        where: {
          status: "COMPLETED",
          completedAt: { gte: eightHoursAgo },
        },
      }),
      prisma.shiftHandover.findMany({
        orderBy: { signedAt: "desc" },
        take: 20,
      }),
    ]);

    const lotoDevices = snap.devices.filter((d) => d.lotoLocked);

    return NextResponse.json({
      currentShift,
      liveSummary: {
        totalKwh: snap.energy.cumulativeKwh,
        batchesCompleted,
        activeAlarmsCount: snap.activeAlarms.length,
        lotoDevicesCount: lotoDevices.length,
        lotoDeviceCodes: lotoDevices.map((d) => d.deviceCode),
        shiftAvailabilityPct: snap.shiftAvailabilityPct,
      },
      handovers,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireRoles(["PLANT_DIRECTOR", "CONTROL_ENGINEER"]);
    await plantEngine.ensureInitialized();

    const body = await req.json();
    const parsed = shiftHandoverSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu bàn giao ca không hợp lệ." },
        { status: 400 }
      );
    }

    const snap = plantEngine.getSnapshot();
    const currentShift = getCurrentShiftInfo();
    const eightHoursAgo = new Date(Date.now() - 8 * 3600 * 1000);
    const batchesCompleted = await prisma.batchOrder.count({
      where: {
        status: "COMPLETED",
        completedAt: { gte: eightHoursAgo },
      },
    });
    const lotoDevicesCount = snap.devices.filter((d) => d.lotoLocked).length;

    const handover = await prisma.shiftHandover.create({
      data: {
        shiftCode: currentShift.shiftCode,
        shiftName: currentShift.shiftName,
        supervisorEmail: session.email,
        supervisorName: session.fullName,
        nextEngineerName: parsed.data.nextEngineerName.trim(),
        totalKwh: snap.energy.cumulativeKwh,
        batchesCompleted,
        activeAlarmsCount: snap.activeAlarms.length,
        lotoDevicesCount,
        handoverNotes: parsed.data.handoverNotes.trim(),
        safetyChecklist: JSON.stringify(parsed.data.safetyChecklist),
      },
    });

    await appendSignedAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: "SHIFT_HANDOVER_SIGNED",
      targetDeviceCode: currentShift.shiftCode,
      newStateJson: JSON.stringify({
        shiftName: currentShift.shiftName,
        nextEngineerName: handover.nextEngineerName,
        totalKwh: handover.totalKwh,
        lotoDevicesCount,
      }),
      source: "OPERATOR_HMI",
      ipAddress: getClientIp(req),
      severity: "INFO",
    });

    return NextResponse.json({ handover }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
