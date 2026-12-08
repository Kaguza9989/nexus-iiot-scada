import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAuth, requireRoles } from "@/lib/rbac";
import { startBatchSchema } from "@/lib/validations";
import { plantEngine } from "@/server/engine/plant-engine";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAuth();
    await plantEngine.ensureInitialized();
    const [batches, snapshot] = await Promise.all([
      prisma.batchOrder.findMany({ orderBy: { startedAt: "desc" }, take: 25 }),
      Promise.resolve(plantEngine.getSnapshot()),
    ]);
    return NextResponse.json({ batches, activeBatch: snapshot.activeBatch });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireRoles(["PLANT_DIRECTOR", "CONTROL_ENGINEER"]);
    const ip = getClientIp(req);
    const body = await req.json();
    const parsed = startBatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Công thức sản xuất không hợp lệ." },
        { status: 400 }
      );
    }

    const activeBatch = await plantEngine.startBatchRecipe(
      parsed.data.recipeKey,
      parsed.data.volumeLiters,
      session,
      ip
    );
    return NextResponse.json({ activeBatch }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
