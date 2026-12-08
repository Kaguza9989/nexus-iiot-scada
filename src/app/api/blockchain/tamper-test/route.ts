import { NextResponse, type NextRequest } from "next/server";
import { handleApiError } from "@/lib/rbac";
import { tamperTestSchema } from "@/lib/validations";
import { restoreTamperedBlock, simulateTamper } from "@/server/services/blockchain.service";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = tamperTestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Yêu cầu kiểm định không hợp lệ." },
        { status: 400 }
      );
    }

    const chain =
      parsed.data.action === "TAMPER"
        ? await simulateTamper(parsed.data.blockId)
        : await restoreTamperedBlock(parsed.data.blockId);

    return NextResponse.json({ chain });
  } catch (error) {
    return handleApiError(error);
  }
}
