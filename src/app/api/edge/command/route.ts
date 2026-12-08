import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { safeJsonParse } from "@/lib/utils";
import { plantEngine } from "@/server/engine/plant-engine";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const token = req.headers.get("x-device-token")?.trim();
  if (!token) {
    return NextResponse.json(
      { error: "Thiếu header x-device-token" },
      { status: 401 }
    );
  }

  await plantEngine.ensureInitialized();
  const dbDev = await prisma.device.findUnique({ where: { deviceToken: token } });
  if (!dbDev) {
    return NextResponse.json({ error: "Device Token không hợp lệ." }, { status: 404 });
  }

  const snapshot = plantEngine.getSnapshot();
  const liveDev = snapshot.devices.find((d) => d.deviceCode === dbDev.deviceCode);

  return NextResponse.json({
    deviceCode: dbDev.deviceCode,
    status: liveDev?.status ?? dbDev.status,
    eStopActive: snapshot.eStopActive,
    controlState: liveDev?.controlState ?? safeJsonParse(dbDev.controlStateJson, {}),
    timestamp: snapshot.timestamp,
  });
}
