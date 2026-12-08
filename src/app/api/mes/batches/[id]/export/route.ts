import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAuth } from "@/lib/rbac";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth();
    const { id } = await context.params;
    const batch = await prisma.batchOrder.findUnique({ where: { id } });

    if (!batch) {
      return NextResponse.json({ error: "Không tìm thấy mẻ sản xuất." }, { status: 404 });
    }

    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

    const lines = [
      "=== HO SO TRUY XUAT NGUON GOC & KIEM DINH CCP HACCP (BATCH GENEALOGY) ===",
      "Nha May,Nha May Thuc Pham & Do Uong VSIP-02 (KCN VSIP Binh Duong)",
      "",
      "Ma Lo (Lot Number),Ma Me (Batch Code),Cong Thuc San Xuat,The Tich (L),Nhiet Muc Tieu (C),Nhiet Dinh Thuc Te (C),Thoi Gian Giu Nhiet (s),Ap Suat Muc Tieu (Bar),Trang Thai Me,Danh Gia HACCP,Ghi Chu QA/QC,Ky Su Khoi Tao,Bat Dau,Hoan Tat",
      [
        batch.lotNumber || batch.batchCode,
        batch.batchCode,
        batch.recipeName,
        batch.volumeLiters,
        batch.targetTempC,
        batch.peakTempC,
        batch.holdDurationSec,
        batch.targetPressureBar,
        batch.status,
        batch.haccpStatus,
        batch.haccpNote || "",
        batch.startedByEmail,
        batch.startedAt.toISOString(),
        batch.completedAt ? batch.completedAt.toISOString() : "DANG CHAY",
      ]
        .map(esc)
        .join(","),
    ];

    const csv = "\uFEFF" + lines.join("\r\n");
    const filename = `HACCP-${batch.lotNumber || batch.batchCode}.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
