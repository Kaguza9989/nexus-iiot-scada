import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getClientIp } from "@/lib/auth";
import { handleApiError, requireRoles } from "@/lib/rbac";
import { plantEngine } from "@/server/engine/plant-engine";

const simulatorSchema = z.object({
  enabled: z.boolean(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await requireRoles(["PLANT_DIRECTOR", "CONTROL_ENGINEER"]);
    const body = await req.json();
    const parsed = simulatorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Trạng thái Simulator không hợp lệ." },
        { status: 400 }
      );
    }

    const snapshot = await plantEngine.setSimulatorEnabled(
      parsed.data.enabled,
      session,
      getClientIp(req)
    );
    return NextResponse.json({ snapshot });
  } catch (error) {
    return handleApiError(error);
  }
}
