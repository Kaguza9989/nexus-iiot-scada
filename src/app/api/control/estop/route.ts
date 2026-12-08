import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { handleApiError, requireRoles } from "@/lib/rbac";
import { eStopSchema } from "@/lib/validations";
import { plantEngine } from "@/server/engine/plant-engine";

export async function POST(req: NextRequest) {
  try {
    const session = await requireRoles(["PLANT_DIRECTOR", "CONTROL_ENGINEER"]);
    const ip = getClientIp(req);

    const body = await req.json();
    const parsed = eStopSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Yêu cầu E-STOP không hợp lệ." },
        { status: 400 }
      );
    }

    if (
      parsed.data.action === "TRIGGER" &&
      parsed.data.confirmationCode.trim().toUpperCase() !== "ESTOP"
    ) {
      return NextResponse.json(
        { error: "Mã xác nhận an toàn 2 bước không khớp (phải nhập chính xác ESTOP)." },
        { status: 400 }
      );
    }

    const snapshot = await plantEngine.handleEStop(parsed.data.action, session, ip);
    return NextResponse.json({ ok: true, snapshot });
  } catch (error) {
    return handleApiError(error);
  }
}
