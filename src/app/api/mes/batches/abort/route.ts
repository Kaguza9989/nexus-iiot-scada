import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { handleApiError, requireRoles } from "@/lib/rbac";
import { plantEngine } from "@/server/engine/plant-engine";

export async function POST(req: NextRequest) {
  try {
    const session = await requireRoles(["PLANT_DIRECTOR", "CONTROL_ENGINEER"]);
    const ip = getClientIp(req);
    const aborted = await plantEngine.abortActiveBatch(session, ip);
    return NextResponse.json({ ok: true, aborted });
  } catch (error) {
    return handleApiError(error);
  }
}
