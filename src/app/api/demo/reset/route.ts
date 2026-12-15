import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { handleApiError, requireAuth } from "@/lib/rbac";
import { plantEngine } from "@/server/engine/plant-engine";
import { restoreAllTamperedBlocks } from "@/server/services/blockchain.service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth();
    const ip = getClientIp(req);

    if (session.role === "VIEWER") {
      return NextResponse.json(
        {
          error:
            "Tài khoản VIEWER không có quyền reset trạng thái thiết bị OT/Blockchain. Vui lòng đăng nhập Kỹ sư Vận hành hoặc Giám đốc để chạy Demo Reset.",
        },
        { status: 403 }
      );
    }

    const actions: string[] = [];

    const chain = await restoreAllTamperedBlocks();
    actions.push(
      chain.valid
        ? "Blockchain: Toàn vẹn (100%)"
        : `Blockchain: còn ${chain.totalBlocks - chain.validBlocks} block chưa khớp`
    );

    let snapshot = null;
    if (session.role === "PLANT_DIRECTOR" || session.role === "CONTROL_ENGINEER") {
      snapshot = await plantEngine.resetForDemo(session, ip);
      actions.push("AIoT: Đã xóa sự cố, đóng E-STOP, gỡ LOTO và bật Simulator 1Hz");
    } else {
      await plantEngine.ensureInitialized();
      snapshot = plantEngine.getSnapshot();
      actions.push("Lưu ý: Tài khoản Thanh tra chỉ khôi phục Blockchain; giữ nguyên trạng thái OT.");
    }

    return NextResponse.json({
      ok: true,
      snapshot,
      chainValid: chain.valid,
      actions,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
