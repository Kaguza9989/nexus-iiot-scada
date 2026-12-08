import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { handleApiError, requireRoles } from "@/lib/rbac";
import { lotoSchema } from "@/lib/validations";
import { plantEngine } from "@/server/engine/plant-engine";

export async function POST(req: NextRequest) {
  try {
    const session = await requireRoles(["PLANT_DIRECTOR", "CONTROL_ENGINEER"]);
    const body = await req.json();
    const parsed = lotoSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Yêu cầu LOTO không hợp lệ." },
        { status: 400 }
      );
    }

    const device = await plantEngine.setDeviceLoto(
      parsed.data.deviceCode,
      parsed.data.lotoLocked,
      parsed.data.reason,
      session,
      getClientIp(req)
    );

    return NextResponse.json({ device });
  } catch (error) {
    return handleApiError(error);
  }
}
