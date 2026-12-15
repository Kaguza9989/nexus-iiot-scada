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
        let closed = false;
        const cleanup = () => {
          if (closed) return;
          closed = true;
          if (unsubscribe) {
            unsubscribe();
            unsubscribe = null;
          }
          if (keepAlive) {
            clearInterval(keepAlive);
            keepAlive = null;
          }
        };

        try {
          controller.enqueue(encoder.encode(`retry: 2000\n\n: connected\n\n`));
        } catch {
          cleanup();
          return;
        }

        const sendSnapshot = (data: unknown) => {
          if (closed) return;
          try {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify(data)}\n\n`)
            );
          } catch {
            cleanup();
          }
        };

        unsubscribe = plantEngine.subscribe(sendSnapshot);

        keepAlive = setInterval(() => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(`: keepalive\n\n`));
          } catch {
            cleanup();
          }
        }, 15000);

        req.signal.addEventListener("abort", () => {
          cleanup();
          try {
            controller.close();
          } catch {
            // already closed
          }
        });
      },
      cancel() {
        if (unsubscribe) {
          unsubscribe();
          unsubscribe = null;
        }
        if (keepAlive) {
          clearInterval(keepAlive);
          keepAlive = null;
        }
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
