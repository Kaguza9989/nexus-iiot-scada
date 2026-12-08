import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { handleApiError } from "@/lib/rbac";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { edgeIngestSchema } from "@/lib/validations";
import { plantEngine } from "@/server/engine/plant-engine";

export async function POST(req: NextRequest) {
  try {
    const token = req.headers.get("x-device-token")?.trim();
    if (!token) {
      return NextResponse.json(
        { error: "Thiếu header x-device-token xác thực phần cứng ESP32/PLC." },
        { status: 401 }
      );
    }

    const ip = getClientIp(req);
    const rl = checkRateLimit(`edge:${token}`, 120, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const body = await req.json();
    const parsed = edgeIngestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Payload cảm biến không hợp lệ." },
        { status: 400 }
      );
    }

    const result = await plantEngine.ingestEdgeHardware(token, parsed.data, ip);
    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
