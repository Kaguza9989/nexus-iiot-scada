import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAuth, requireRoles } from "@/lib/rbac";
import { restockPartSchema } from "@/lib/validations";
import { appendSignedAuditLog } from "@/server/services/ledger.service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAuth();
    const parts = await prisma.sparePart.findMany({
      orderBy: [{ stockQty: "asc" }, { sku: "asc" }],
    });
    return NextResponse.json({ parts });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireRoles(["PLANT_DIRECTOR", "CONTROL_ENGINEER"]);
    const body = await req.json();
    const parsed = restockPartSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Số lượng nhập kho không hợp lệ." },
        { status: 400 }
      );
    }

    const part = await prisma.sparePart.update({
      where: { id: parsed.data.id },
      data: { stockQty: { increment: parsed.data.deltaQty } },
    });

    await appendSignedAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: "CMMS_SPARE_PART_RESTOCKED",
      targetDeviceCode: part.compatibleDevice,
      newStateJson: JSON.stringify({
        sku: part.sku,
        deltaQty: parsed.data.deltaQty,
        newStockQty: part.stockQty,
      }),
      source: "OPERATOR_HMI",
      ipAddress: getClientIp(req),
      severity: "INFO",
    });

    return NextResponse.json({ part });
  } catch (error) {
    return handleApiError(error);
  }
}
