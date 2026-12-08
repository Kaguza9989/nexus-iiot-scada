import { NextResponse, type NextRequest } from "next/server";
import { handleApiError } from "@/lib/rbac";
import { getTracePassport } from "@/server/services/blockchain.service";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ batchId: string }> }
) {
  try {
    const { batchId } = await context.params;
    const origin = req.nextUrl.origin || "http://localhost:3000";
    const passport = await getTracePassport(batchId, origin);

    if (!passport) {
      return NextResponse.json({ error: "Không tìm thấy hồ sơ lô sản xuất." }, { status: 404 });
    }

    return NextResponse.json(passport);
  } catch (error) {
    return handleApiError(error);
  }
}
