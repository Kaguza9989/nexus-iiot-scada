import { NextResponse } from "next/server";
import { handleApiError, requireAuth } from "@/lib/rbac";
import { plantEngine } from "@/server/engine/plant-engine";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAuth();
    await plantEngine.ensureInitialized();
    return NextResponse.json({ snapshot: plantEngine.getSnapshot() });
  } catch (error) {
    return handleApiError(error);
  }
}
