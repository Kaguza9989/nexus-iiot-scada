import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { handleApiError, requireRoles } from "@/lib/rbac";
import { deviceCommandSchema } from "@/lib/validations";
import { plantEngine } from "@/server/engine/plant-engine";

export async function POST(req: NextRequest) {
  try {
    const session = await requireRoles(["PLANT_DIRECTOR", "CONTROL_ENGINEER"]);
    const ip = getClientIp(req);
    const rl = checkRateLimit(`cmd:${session.userId}`, 90, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const body = await req.json();
    const parsed = deviceCommandSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Lệnh điều khiển OT không hợp lệ." },
        { status: 400 }
      );
    }

    const device = await plantEngine.sendCommand(parsed.data, session, ip, {
      requireConfirmation: true,
    });
    return NextResponse.json({ device, snapshot: plantEngine.getSnapshot() });
  } catch (error) {
    return handleApiError(error);
  }
}
