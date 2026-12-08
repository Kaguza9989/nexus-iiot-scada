import { NextResponse } from "next/server";
import { handleApiError, requireAuth } from "@/lib/rbac";
import { plantEngine } from "@/server/engine/plant-engine";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAuth();
    const uns = await plantEngine.getIsa95UnsTree();
    return NextResponse.json(uns);
  } catch (error) {
    return handleApiError(error);
  }
}
