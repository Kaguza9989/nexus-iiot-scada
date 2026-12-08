import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireRoles } from "@/lib/rbac";
import { updateWorkOrderSchema } from "@/lib/validations";
import { appendSignedAuditLog } from "@/server/services/ledger.service";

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

    const existing = await prisma.workOrder.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Không tìm thấy phiếu bảo trì." }, { status: 404 });
    }

    const skuToUse =
      parsed.data.sparePartSku !== undefined ? parsed.data.sparePartSku : existing.sparePartSku;
    const qtyToUse = parsed.data.sparePartQty ?? existing.sparePartQty ?? 1;

    let materialCostVnd = existing.materialCostVnd;
    let updatedPart = null;

    if (parsed.data.status === "COMPLETED" && existing.status !== "COMPLETED" && skuToUse) {
      const part = await prisma.sparePart.findUnique({ where: { sku: skuToUse } });
      if (part) {
        const deduct = Math.min(part.stockQty, qtyToUse);
        updatedPart = await prisma.sparePart.update({
          where: { id: part.id },
          data: { stockQty: Math.max(0, part.stockQty - deduct) },
        });
        materialCostVnd = part.unitCostVnd * qtyToUse;

        await appendSignedAuditLog({
          actorId: session.userId,
          actorEmail: session.email,
          actorRole: session.role,
          action: "CMMS_SPARE_PART_DEDUCTED",
          targetDeviceCode: existing.deviceCode,
          newStateJson: JSON.stringify({
            ticketCode: existing.ticketCode,
            sku: part.sku,
            deductedQty: deduct,
            remainingStock: updatedPart.stockQty,
            materialCostVnd,
          }),
          source: "OPERATOR_HMI",
          ipAddress: ip,
          severity: updatedPart.stockQty <= updatedPart.minStock ? "WARN" : "INFO",
        });
      }
    }

    const workOrder = await prisma.workOrder.update({
      where: { id },
      data: {
        status: parsed.data.status,
        ...(parsed.data.spareParts ? { spareParts: parsed.data.spareParts } : {}),
        ...(parsed.data.sparePartSku !== undefined ? { sparePartSku: parsed.data.sparePartSku } : {}),
        ...(parsed.data.sparePartQty ? { sparePartQty: parsed.data.sparePartQty } : {}),
        ...(parsed.data.status === "COMPLETED"
          ? { completedAt: new Date(), materialCostVnd }
          : {}),
      },
    });

    await appendSignedAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: `CMMS_WORK_ORDER_${parsed.data.status}`,
      targetDeviceCode: workOrder.deviceCode,
      newStateJson: JSON.stringify({
        ticketCode: workOrder.ticketCode,
        status: workOrder.status,
        materialCostVnd: workOrder.materialCostVnd,
      }),
      source: "OPERATOR_HMI",
      ipAddress: ip,
      severity: "INFO",
    });

    return NextResponse.json({ workOrder, updatedPart });
  } catch (error) {
    return handleApiError(error);
  }
}
