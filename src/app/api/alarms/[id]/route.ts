import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireRoles } from "@/lib/rbac";
import { alarmActionSchema } from "@/lib/validations";
import { plantEngine } from "@/server/engine/plant-engine";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(["PLANT_DIRECTOR", "CONTROL_ENGINEER"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = alarmActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Trạng thái không hợp lệ." }, { status: 400 });
    }

    const now = new Date();
    const alarm = await prisma.alarmEvent.update({
      where: { id },
      data: {
        status: parsed.data.status,
        acknowledgedBy: session.email,
        acknowledgedAt: now,
        ...(parsed.data.status === "RESOLVED" ? { resolvedAt: now } : {}),
      },
    });

    await plantEngine.reloadAlarms();
    return NextResponse.json({ alarm });
  } catch (error) {
    return handleApiError(error);
  }
}
