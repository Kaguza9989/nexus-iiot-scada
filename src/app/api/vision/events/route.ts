import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { handleApiError, requireAuth } from "@/lib/rbac";
import { visionEventSchema } from "@/lib/validations";
import { appendSignedAuditLog } from "@/server/services/ledger.service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAuth();
    const events = await prisma.visionEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    return NextResponse.json({ events });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth();
    const rl = checkRateLimit(`vision-evt:${session.userId}`, 30, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const body = await req.json();
    const parsed = visionEventSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Sự kiện AI Vision không hợp lệ." },
        { status: 400 }
      );
    }

    const event = await prisma.visionEvent.create({
      data: parsed.data,
    });

    await appendSignedAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: `AI_VISION_${parsed.data.eventType}`,
      targetDeviceCode: parsed.data.cameraCode,
      newStateJson: JSON.stringify({
        label: parsed.data.label,
        confidence: parsed.data.confidence,
        actionTaken: parsed.data.actionTaken,
      }),
      source: "AI_VISION_EDGE",
      ipAddress: getClientIp(req),
      severity: parsed.data.severity,
    });

    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
