import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { handleApiError, requireRoles } from "@/lib/rbac";
import { pidConfigSchema } from "@/lib/validations";
import { plantEngine } from "@/server/engine/plant-engine";

export async function POST(req: NextRequest) {
  try {
    const session = await requireRoles(["PLANT_DIRECTOR", "CONTROL_ENGINEER"]);
    const body = await req.json();
    const parsed = pidConfigSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Cấu hình PID không hợp lệ." },
        { status: 400 }
      );
    }

    const pid = await plantEngine.updatePidConfig(parsed.data, session, getClientIp(req));
    return NextResponse.json({ pid });
  } catch (error) {
    return handleApiError(error);
  }
}
