import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireRoles } from "@/lib/rbac";
import { updateWorkOrderSchema } from "@/lib/validations";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(["PLANT_DIRECTOR", "CONTROL_ENGINEER"]);
    const { id } = await context.params;
    const ip = getClientIp(req);
    const body = await req.json();
    const parsed = updateWorkOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dữ liệu cập nhật phiếu không hợp lệ." }, { status: 400 });
    }

    const workOrder = await prisma.workOrder.update({
      where: { id },
      data: {
        status: parsed.data.status,
        ...(parsed.data.spareParts ? { spareParts: parsed.data.spareParts } : {}),
        ...(parsed.data.status === "COMPLETED" ? { completedAt: new Date() } : {}),
      },
    });

    await prisma.controlAuditLog.create({
      data: {
        actorId: session.userId,
        actorEmail: session.email,
        actorRole: session.role,
        action: `CMMS_WORK_ORDER_${parsed.data.status}`,
        targetDeviceCode: workOrder.deviceCode,
        newStateJson: JSON.stringify({ ticketCode: workOrder.ticketCode, status: workOrder.status }),
        source: "OPERATOR_HMI",
        ipAddress: ip,
        severity: "INFO",
      },
    });

    return NextResponse.json({ workOrder });
  } catch (error) {
    return handleApiError(error);
  }
}
