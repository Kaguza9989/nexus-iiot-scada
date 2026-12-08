import { NextResponse, type NextRequest } from "next/server";
import { handleApiError, requireAuth } from "@/lib/rbac";
import { whatIfSchema } from "@/lib/validations";
import { plantEngine } from "@/server/engine/plant-engine";

export async function POST(req: NextRequest) {
  try {
    await requireAuth();
    const body = await req.json();
    const parsed = whatIfSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Thông số kịch bản What-If không hợp lệ." },
        { status: 400 }
      );
    }

    const result = await plantEngine.runWhatIfSimulation(parsed.data);
    return NextResponse.json({ result });
  } catch (error) {
    return handleApiError(error);
  }
}
