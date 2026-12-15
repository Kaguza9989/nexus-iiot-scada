import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { handleApiError, requireAuth } from "@/lib/rbac";
import { copilotQuerySchema } from "@/lib/validations";
import { askIndustrialCopilot } from "@/server/services/copilot.service";

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth();
    const ip = getClientIp(req);
    const rl = checkRateLimit(`copilot:${session.userId}`, 30, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const body = await req.json();
    const parsed = copilotQuerySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Câu hỏi không hợp lệ." },
        { status: 400 }
      );
    }

    const reply = await askIndustrialCopilot({
      message: parsed.data.message,
      apiKey: parsed.data.apiKey,
      previousInteractionId: parsed.data.previousInteractionId,
      confirmedAction: parsed.data.confirmedAction,
      history: parsed.data.history,
      actor: session,
      ipAddress: ip,
    });

    return NextResponse.json(reply);
  } catch (error) {
    return handleApiError(error);
  }
}
