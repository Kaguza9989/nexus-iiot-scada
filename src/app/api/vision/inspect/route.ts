import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { handleApiError, requireAuth } from "@/lib/rbac";
import { visionInspectSchema } from "@/lib/validations";
import { analyzeVisionImage } from "@/server/services/copilot.service";
import { appendSignedAuditLog } from "@/server/services/ledger.service";

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth();
    const rl = checkRateLimit(`vision-inspect:${session.userId}`, 20, 60_000);
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

    const body = await req.json();
    const parsed = visionInspectSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Ảnh tải lên không hợp lệ." },
        { status: 400 }
      );
    }

    const analysis = await analyzeVisionImage(parsed.data);
    const event = await prisma.visionEvent.create({
      data: {
        cameraCode: analysis.cameraCode,
        cameraName: analysis.cameraName,
        eventType: analysis.eventType,
        label: analysis.label,
        confidence: analysis.confidence,
        actionTaken: analysis.actionTaken,
        severity: analysis.severity,
      },
    });

    await appendSignedAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      actorRole: session.role,
      action: "AI_VISION_IMAGE_SCANNED",
      targetDeviceCode: analysis.cameraCode,
      newStateJson: JSON.stringify({
        eventType: analysis.eventType,
        confidence: analysis.confidence,
        engine: analysis.engine,
      }),
      source: "AI_VISION_EDGE",
      ipAddress: getClientIp(req),
      severity: analysis.severity,
    });

    return NextResponse.json({ event, analysis }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
