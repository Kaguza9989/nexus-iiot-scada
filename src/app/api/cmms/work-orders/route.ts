import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAuth, requireRoles } from "@/lib/rbac";
import { createWorkOrderSchema } from "@/lib/validations";
import { appendSignedAuditLog } from "@/server/services/ledger.service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAuth();
    const workOrders = await prisma.workOrder.findMany({
      orderBy: { createdAt: "desc" },
      take: 60,
    });
    return NextResponse.json({ workOrders });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireRoles(["PLANT_DIRECTOR", "CONTROL_ENGINEER"]);
    const ip = getClientIp(req);
    const body = await req.json();
    const parsed = createWorkOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Thông tin phiếu bảo trì không hợp lệ." },
        { status: 400 }
      );
    }

    const ticketCode = `WO-${Date.now().toString().slice(-6)}`;
    let sparePartsLabel = parsed.data.spareParts;
    if (parsed.data.sparePartSku) {
      const part = await prisma.sparePart.findUnique({
        where: { sku: parsed.data.sparePartSku },
      });
      if (part) {
        sparePartsLabel = `${part.name} (${part.sku} × ${parsed.data.sparePartQty ?? 1} ${part.unit})`;
      }
    }

    const workOrder = await prisma.workOrder.create({
      data: {
        ticketCode,
        deviceCode: parsed.data.deviceCode,
        title: parsed.data.title,
        rootCause: parsed.data.rootCause,
        spareParts: sparePartsLabel,
        sparePartSku: parsed.data.sparePartSku ?? null,
        sparePartQty: parsed.data.sparePartQty ?? 1,
        priority: parsed.data.priority,
        status: "PENDING",
        assigneeName: parsed.data.assigneeName,
        createdByEmail: session.email,
        source: parsed.data.source,
      },
    });

    await appendSignedAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: "CMMS_WORK_ORDER_CREATED",
      targetDeviceCode: workOrder.deviceCode,
      newStateJson: JSON.stringify({
        ticketCode,
        priority: workOrder.priority,
        sparePartSku: workOrder.sparePartSku,
      }),
      source: "OPERATOR_HMI",
      ipAddress: ip,
      severity: workOrder.priority === "URGENT" ? "WARN" : "INFO",
    });

    return NextResponse.json({ workOrder }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
