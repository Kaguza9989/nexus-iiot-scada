import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAuth } from "@/lib/rbac";
import { maskDeviceToken } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await requireAuth();
    const canViewRawToken =
      session.role === "PLANT_DIRECTOR" || session.role === "CONTROL_ENGINEER";

    const devices = await prisma.device.findMany({
      orderBy: [{ zone: "asc" }, { deviceCode: "asc" }],
      select: {
        id: true,
        deviceCode: true,
        name: true,
        zone: true,
        protocol: true,
        status: true,
        isHardwareLive: true,
        deviceToken: true,
        lastHeartbeatAt: true,
      },
    });
    return NextResponse.json({
      devices: devices.map((d) => ({
        ...d,
        deviceToken: canViewRawToken ? d.deviceToken : maskDeviceToken(d.deviceToken),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
