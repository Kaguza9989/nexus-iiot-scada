import { NextResponse, type NextRequest } from "next/server";
import { requireAuth, handleApiError } from "@/lib/rbac";
import { plantEngine } from "@/server/engine/plant-engine";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireAuth();
    await plantEngine.ensureInitialized();

    const encoder = new TextEncoder();
    let unsubscribe: (() => void) | null = null;
    let keepAlive: NodeJS.Timeout | null = null;

    const stream = new ReadableStream({
      start(controller) {
        const sendSnapshot = (data: unknown) => {
          try {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify(data)}\n\n`)
            );
          } catch {
            // Stream closed
          }
        };

        unsubscribe = plantEngine.subscribe(sendSnapshot);

        keepAlive = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(`: keepalive\n\n`));
          } catch {
            // Stream closed
          }
        }, 15000);

        req.signal.addEventListener("abort", () => {
          if (unsubscribe) unsubscribe();
          if (keepAlive) clearInterval(keepAlive);
          try {
            controller.close();
          } catch {
            // already closed
          }
        });
      },
      cancel() {
        if (unsubscribe) unsubscribe();
        if (keepAlive) clearInterval(keepAlive);
      },
    });

    return new NextResponse(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
