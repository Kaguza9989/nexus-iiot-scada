import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { handleApiError, requireRoles } from "@/lib/rbac";
import { setTariffSchema } from "@/lib/validations";
import { plantEngine } from "@/server/engine/plant-engine";

export async function POST(req: NextRequest) {
  try {
    const session = await requireRoles(["PLANT_DIRECTOR", "CONTROL_ENGINEER"]);
    const ip = getClientIp(req);
    const body = await req.json();
    const parsed = setTariffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Biểu giá EVN không hợp lệ." }, { status: 400 });
    }

    const energy = await plantEngine.setTariffType(parsed.data.tariffType, session, ip);
    return NextResponse.json({ energy });
  } catch (error) {
    return handleApiError(error);
  }
}
