import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { handleApiError, requireRoles } from "@/lib/rbac";
import { faultInjectSchema } from "@/lib/validations";
import { plantEngine } from "@/server/engine/plant-engine";

export async function POST(req: NextRequest) {
  try {
    const session = await requireRoles(["PLANT_DIRECTOR", "CONTROL_ENGINEER"]);
    const ip = getClientIp(req);

    const body = await req.json();
    const parsed = faultInjectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Loại sự cố giả lập không hợp lệ." },
        { status: 400 }
      );
    }

    if (parsed.data.faultType !== "CLEAR_FAULTS" && !parsed.data.confirmRiskAck) {
      return NextResponse.json(
        {
          error:
            "Kích hoạt diễn tập sự cố FAT/SAT yêu cầu xác nhận an toàn trên giao diện trước khi thực thi.",
        },
        { status: 400 }
      );
    }

    const result = await plantEngine.injectFault(parsed.data.faultType, session, ip);
    return NextResponse.json({
      ...result,
      snapshot: plantEngine.getSnapshot(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
