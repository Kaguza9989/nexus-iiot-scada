import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAuth } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAuth();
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
    return NextResponse.json({ devices });
  } catch (error) {
    return handleApiError(error);
  }
}
