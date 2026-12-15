"use client";

import * as React from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  PlayCircle,
  X,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  RotateCcw,
  Loader2,
  AlertTriangle,
  SkipForward,
  Wifi,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useTelemetryStream } from "@/components/scada/telemetry-stream-context";
import type { PlantSnapshot } from "@/server/engine/plant-engine";

interface DemoStep {
  number: number;
  title: string;
  duration: string;
  route: string;
  pillar: "AUTH" | "AIOT" | "AI" | "BLOCKCHAIN";
  summary: string;
  actionHint: string;
  checkMode: "SNAPSHOT" | "SSE" | "BLOCKCHAIN" | "TRACE";
  onEnter?: () => void;
}

const DEMO_ROUTES = [
  "/environment",
  "/vision",
  "/scada",
  "/blockchain",
  "/trace/VSIP-2026-001",
] as const;

const STEP_TIMEOUT_MS = 10_000;
const API_TIMEOUT_MS = 8_000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = API_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      cache: "no-store",
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export function DemoModeGuide({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    snapshot,
    status: streamStatus,
    reconnectNow,
    pushSnapshot,
  } = useTelemetryStream();

  const [stepIdx, setStepIdx] = React.useState(0);
  const [stepStatus, setStepStatus] = React.useState<"READY" | "LOADING" | "ERROR">("READY");
  const [stepError, setStepError] = React.useState<string | null>(null);
  const [loadingMsg, setLoadingMsg] = React.useState<string>("Đang tải dữ liệu bước...");
  const [resetState, setResetState] = React.useState<{
    status: "IDLE" | "RESETTING" | "DONE" | "ERROR";
    message: string | null;
    actions: string[];
  }>({ status: "IDLE", message: null, actions: [] });

  const autoResetDoneRef = React.useRef(false);
  const stepSeqRef = React.useRef(0);
  const pendingStepRef = React.useRef<number | null>(null);
  const stepTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const streamStatusRef = React.useRef(streamStatus);
  const snapshotRef = React.useRef(snapshot);

  React.useEffect(() => {
    streamStatusRef.current = streamStatus;
  }, [streamStatus]);

  React.useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  const steps: DemoStep[] = React.useMemo(
    () => [
      {
        number: 1,
        title: "Đăng nhập & Trạng thái Sạch OT/IT",
        duration: "0:00 – 0:30",
        route: "/environment",
        pillar: "AUTH",
        checkMode: "SNAPSHOT",
        summary:
          "Hệ thống xác thực JWT HttpOnly Cookie theo 4 vai trò và tự động reset trạng thái sạch (Blockchain Toàn vẹn, xóa sự cố, bật Simulator, đóng E-STOP).",
        actionHint:
          "Bấm 'Bắt đầu' để vào bước giám sát realtime, hoặc bấm 'Reset Demo' bất kỳ lúc nào để đưa toàn hệ thống về trạng thái chuẩn.",
      },
      {
        number: 2,
        title: "Dữ liệu Realtime & Simulator AIoT",
        duration: "0:30 – 1:15",
        route: "/environment",
        pillar: "AIOT",
        checkMode: "SSE",
        summary:
          "Theo dõi 4 trạm cảm biến môi trường (PM2.5, CO/NH₃, Kho lạnh, Nước thải pH) đồng bộ SSE 1 giây với 3 màu QCVN.",
        actionHint:
          "Chỉ cho BGK thấy nhãn 'Dữ liệu mô phỏng (Simulator 1Hz)', nút Tắt/Bật Simulator và bộ lọc lịch sử theo thời gian.",
      },
      {
        number: 3,
        title: "Sự cố & Cảnh báo tại /environment",
        duration: "1:15 – 2:10",
        route: "/environment",
        pillar: "AIOT",
        checkMode: "SSE",
        summary:
          "Dùng trực tiếp nút 'Mô phỏng sự cố' và 'Khôi phục bình thường' ngay trên /environment (gọi /api/control/fault-inject).",
        actionHint:
          "1) Bấm 'Mô phỏng sự cố' và xác nhận trên modal → xem chỉ số chuyển Đỏ & quạt FAN-01 tự bật.\n2) Sau khi ARIA phân tích, bấm 'Khôi phục bình thường' để đưa hệ thống về trạng thái xanh.",
      },
      {
        number: 4,
        title: "AI Phân tích (ARIA + Vision + Anomaly)",
        duration: "2:10 – 3:05",
        route: "/vision",
        pillar: "AI",
        checkMode: "SNAPSHOT",
        summary:
          "Trợ lý ARIA đọc dữ liệu thật giải thích nguyên nhân & chặn lệnh nguy hiểm; kết hợp Thị giác AI (PPE/QC) & Anomaly Z-Score.",
        actionHint:
          "Bấm biểu tượng ARIA góc dưới phải hỏi: 'Phân tích tình trạng nhà máy' hoặc thử lệnh tắt máy để thấy bước xác nhận an toàn.",
        onEnter: () => {
          window.dispatchEvent(new CustomEvent("nexus-open-aria"));
        },
      },
      {
        number: 5,
        title: "Điều khiển Digital Twin IIoT & DVR",
        duration: "3:05 – 3:45",
        route: "/scada",
        pillar: "AIOT",
        checkMode: "SSE",
        summary:
          "Sơ đồ P&ID tương tác theo RPM/áp suất, Vòng kín PID Auto, Khóa LOTO, E-STOP 2 bước và Hộp đen DVR tua lại 120s.",
        actionHint:
          "Bấm trực tiếp vào Bồn Thanh trùng hoặc Động cơ MTR-01 để mở Drawer điều khiển và thử nút REPLAY trên thanh DVR.",
      },
      {
        number: 6,
        title: "Blockchain Chống sửa trộm (/blockchain)",
        duration: "3:45 – 4:30",
        route: "/blockchain",
        pillar: "BLOCKCHAIN",
        checkMode: "BLOCKCHAIN",
        summary:
          "Ghi nhận khối QCVN mới, kiểm chứng Merkle Root + SHA-256, giả lập sửa trộm DB để phát hiện sai lệch tức thì và khôi phục.",
        actionHint:
          "Bấm 'Ghi nhận Khối Quan trắc QCVN' → bấm 'Giả lập sửa trộm DB' (báo Đỏ) → bấm 'Khôi phục Block' (trở lại Xanh 100%).",
      },
      {
        number: 7,
        title: "Tra cứu Công khai QR (/trace/VSIP-2026-001)",
        duration: "4:30 – 5:00",
        route: "/trace/VSIP-2026-001",
        pillar: "BLOCKCHAIN",
        checkMode: "TRACE",
        summary:
          "Cổng truy xuất công khai Read-Only cho khách hàng & cơ quan quản lý: hành trình lô HACCP, dữ liệu môi trường kèm Hash & mã QR.",
        actionHint:
          "Kiểm tra nhãn 'Toàn vẹn • Read-Only' và danh sách thông số môi trường niêm phong SHA-256.",
      },
    ],
    []
  );

  const clearStepTimer = React.useCallback(() => {
    if (stepTimerRef.current) {
      clearTimeout(stepTimerRef.current);
      stepTimerRef.current = null;
    }
  }, []);

  const prefetchDemoRoutes = React.useCallback(() => {
    for (const r of DEMO_ROUTES) {
      router.prefetch(r);
    }
  }, [router]);

  const runResetDemo = React.useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    setResetState({
      status: "RESETTING",
      message: "Đang đưa Blockchain về Toàn vẹn, xóa sự cố, đóng E-STOP & bật Simulator...",
      actions: [],
    });
    try {
      const res = await fetchWithTimeout("/api/demo/reset", { method: "POST" }, API_TIMEOUT_MS);
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        snapshot?: PlantSnapshot;
        actions?: string[];
      };

      if (!res.ok) {
        const errMsg = json.error || `Reset Demo thất bại (HTTP ${res.status}).`;
        setResetState({
          status: "ERROR",
          message: errMsg,
          actions: [],
        });
        return { ok: false, error: errMsg };
      }

      if (json.snapshot) {
        pushSnapshot(json.snapshot);
      }
      if (streamStatusRef.current !== "LIVE") {
        reconnectNow();
      }
      setResetState({
        status: "DONE",
        message: "Trạng thái Demo sạch 100% — sẵn sàng từ Bước 1.",
        actions: json.actions ?? [],
      });
      return { ok: true };
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === "AbortError";
      const errMsg = isTimeout
        ? "Hết thời gian chờ (8s) khi reset Demo. Kiểm tra kết nối hoặc bấm Thử lại."
        : "Lỗi kết nối khi reset Demo.";
      setResetState({
        status: "ERROR",
        message: errMsg,
        actions: [],
      });
      return { ok: false, error: errMsg };
    }
  }, [pushSnapshot, reconnectNow]);

  const verifyStepReadiness = React.useCallback(
    async (target: DemoStep, seq: number): Promise<{ ok: boolean; error?: string }> => {
      if (target.checkMode === "SNAPSHOT") {
        if (!snapshotRef.current) {
          setLoadingMsg(`Đang tải dữ liệu bước ${target.number}...`);
          const res = await fetchWithTimeout("/api/telemetry/snapshot", {}, API_TIMEOUT_MS);
          if (!res.ok) {
            return {
              ok: false,
              error: `API trạng thái trả về lỗi HTTP ${res.status}.`,
            };
          }
          const json = (await res.json()) as { snapshot?: PlantSnapshot };
          if (json.snapshot && seq === stepSeqRef.current) {
            pushSnapshot(json.snapshot);
          }
        }
        return { ok: true };
      }

      if (target.checkMode === "SSE") {
        if (streamStatusRef.current !== "LIVE") {
          setLoadingMsg(`Đang đồng bộ luồng SSE realtime cho bước ${target.number}...`);
          reconnectNow();
          // Fallback snapshot so UI has live data immediately while SSE connects
          const res = await fetchWithTimeout("/api/telemetry/snapshot", {}, 5000);
          if (!res.ok) {
            return {
              ok: false,
              error: `Không thể lấy telemetry bước ${target.number} (HTTP ${res.status}).`,
            };
          }
          const json = (await res.json()) as { snapshot?: PlantSnapshot };
          if (json.snapshot && seq === stepSeqRef.current) {
            pushSnapshot(json.snapshot);
          }
        }
        return { ok: true };
      }

      if (target.checkMode === "BLOCKCHAIN") {
        setLoadingMsg("Đang kiểm định chuỗi khối Blockchain SHA-256...");
        const res = await fetchWithTimeout("/api/blockchain", {}, API_TIMEOUT_MS);
        if (!res.ok) {
          return {
            ok: false,
            error: `Không tải được sổ cái Blockchain (HTTP ${res.status}).`,
          };
        }
        return { ok: true };
      }

      if (target.checkMode === "TRACE") {
        setLoadingMsg("Đang tải hộ chiếu truy xuất QR công khai...");
        const res = await fetchWithTimeout("/api/trace/VSIP-2026-001", {}, API_TIMEOUT_MS);
        if (!res.ok) {
          return {
            ok: false,
            error: `Không tải được hồ sơ lô VSIP-2026-001 (HTTP ${res.status}).`,
          };
        }
        return { ok: true };
      }

      return { ok: true };
    },
    [pushSnapshot, reconnectNow]
  );

  const executeStepTransition = React.useCallback(
    async (idx: number, withResetFirst = false) => {
      const target = steps[idx];
      if (!target) return;

      clearStepTimer();
      stepSeqRef.current += 1;
      const mySeq = stepSeqRef.current;

      setStepIdx(idx);
      setStepError(null);
      setStepStatus("LOADING");
      setLoadingMsg(
        withResetFirst
          ? "Đang reset trạng thái sạch trước Bước 1..."
          : `Đang tải bước ${target.number} (${target.route})...`
      );
      pendingStepRef.current = idx;

      stepTimerRef.current = setTimeout(() => {
        if (mySeq !== stepSeqRef.current) return;
        pendingStepRef.current = null;
        setStepStatus("ERROR");
        setStepError(
          `Bước ${target.number} vượt quá thời gian chờ (${STEP_TIMEOUT_MS / 1000}s) khi mở ${target.route}. Bạn có thể bấm Thử lại hoặc Bỏ qua bước.`
        );
      }, STEP_TIMEOUT_MS);

      try {
        if (withResetFirst) {
          const resetRes = await runResetDemo();
          if (mySeq !== stepSeqRef.current) return;
          if (!resetRes.ok) {
            clearStepTimer();
            pendingStepRef.current = null;
            setStepStatus("ERROR");
            setStepError(
              resetRes.error || "Reset trạng thái sạch thất bại. Bấm Thử lại hoặc Bỏ qua bước."
            );
            return;
          }
        }

        const ready = await verifyStepReadiness(target, mySeq);
        if (mySeq !== stepSeqRef.current) return;
        if (!ready.ok) {
          clearStepTimer();
          pendingStepRef.current = null;
          setStepStatus("ERROR");
          setStepError(ready.error || "Không nhận được phản hồi từ API.");
          return;
        }

        if (pathname !== target.route) {
          setLoadingMsg(`Đang chuyển tới ${target.route}...`);
          router.push(target.route);
        } else {
          clearStepTimer();
          pendingStepRef.current = null;
          setStepStatus("READY");
          target.onEnter?.();
        }
      } catch (err) {
        if (mySeq !== stepSeqRef.current) return;
        clearStepTimer();
        pendingStepRef.current = null;
        const isTimeout = err instanceof Error && err.name === "AbortError";
        setStepStatus("ERROR");
        setStepError(
          isTimeout
            ? `API không phản hồi trong ${API_TIMEOUT_MS / 1000}s tại bước ${target.number}.`
            : `Lỗi kết nối khi mở bước ${target.number}.`
        );
      }
    },
    [clearStepTimer, pathname, router, runResetDemo, steps, verifyStepReadiness]
  );

  // When pathname finishes transitioning to the pending step route, mark step READY
  React.useEffect(() => {
    if (pendingStepRef.current === null) return;
    const target = steps[pendingStepRef.current];
    if (target && pathname === target.route) {
      clearStepTimer();
      pendingStepRef.current = null;
      setStepStatus("READY");
      setStepError(null);
      target.onEnter?.();
    }
  }, [clearStepTimer, pathname, steps]);

  // Prefetch routes & auto-reset clean state when Demo Mode opens
  React.useEffect(() => {
    if (!open) return;
    prefetchDemoRoutes();

    const params = new URLSearchParams(window.location.search);
    const shouldForceReset = params.get("reset") === "1";

    if (shouldForceReset || !autoResetDoneRef.current) {
      autoResetDoneRef.current = true;
      if (shouldForceReset) {
        params.delete("reset");
        const nextQuery = params.toString();
        const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ""}`;
        window.history.replaceState({}, "", nextUrl);
      }
      void (async () => {
        setStepStatus("LOADING");
        setLoadingMsg("Đang reset về trạng thái sạch trước Bước 1...");
        const res = await runResetDemo();
        setStepStatus(res.ok ? "READY" : "ERROR");
        if (!res.ok) {
          setStepError(
            res.error || "Không thể tự reset trạng thái sạch. Bấm Thử lại hoặc Bỏ qua bước."
          );
        }
      })();
    }
  }, [open, prefetchDemoRoutes, runResetDemo]);

  React.useEffect(() => {
    if (!open) {
      clearStepTimer();
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      clearStepTimer();
    };
  }, [clearStepTimer, open, onClose]);

  if (!open) return null;

  const current = steps[stepIdx]!;
  const isBusy = stepStatus === "LOADING" || resetState.status === "RESETTING";

  function skipCurrentStep() {
    clearStepTimer();
    pendingStepRef.current = null;
    setStepError(null);
    setStepStatus("READY");
    if (stepIdx < steps.length - 1) {
      void executeStepTransition(stepIdx + 1, false);
    }
  }

  return (
    <aside
      role="region"
      aria-label="Hướng dẫn Demo Mode Bảng D"
      className="fixed bottom-4 left-4 z-[70] w-[calc(100vw-2rem)] sm:w-[430px] rounded-2xl border-2 border-primary/50 bg-card/95 text-card-foreground backdrop-blur-xl shadow-2xl p-4 space-y-3 no-print"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge variant="default" className="text-[10px]">
              <PlayCircle className="h-3 w-3" />
              DEMO MODE • {current.duration}
            </Badge>
            <Badge variant="outline" className="text-[10px] font-mono">
              Bước {current.number}/{steps.length}
            </Badge>
            <Badge
              variant={streamStatus === "LIVE" ? "success" : "warning"}
              className="text-[10px]"
            >
              <Wifi className="h-2.5 w-2.5" />
              {streamStatus === "LIVE" ? "SSE OK" : "SSE Sync"}
            </Badge>
          </div>
          <h3 className="font-extrabold text-sm mt-1.5">{current.title}</h3>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Button
            size="sm"
            variant="outline"
            disabled={isBusy}
            onClick={() => void runResetDemo()}
            title="Reset thủ công Blockchain, Sự cố, Simulator và E-STOP về trạng thái sạch"
            className="h-7 px-2 text-[11px] font-bold"
          >
            <RotateCcw className={`h-3 w-3 ${resetState.status === "RESETTING" ? "animate-spin" : ""}`} />
            Reset Demo
          </Button>
          <button
            type="button"
            aria-label="Đóng hướng dẫn Demo Mode"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Step progress dots */}
      <div className="flex items-center gap-1">
        {steps.map((s, idx) => (
          <button
            key={s.number}
            type="button"
            disabled={isBusy}
            title={`Bước ${s.number}: ${s.title}`}
            onClick={() => void executeStepTransition(idx, false)}
            className={`h-2 flex-1 rounded-full transition cursor-pointer disabled:opacity-60 ${
              idx === stepIdx
                ? stepStatus === "ERROR"
                  ? "bg-rose-500"
                  : "bg-primary"
                : idx < stepIdx
                ? "bg-emerald-500/70"
                : "bg-muted"
            }`}
          />
        ))}
      </div>

      {/* Reset feedback banner */}
      {resetState.status === "DONE" && resetState.message && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-600 dark:text-emerald-400 flex items-start gap-2">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-bold">{resetState.message}</p>
            {resetState.actions.length > 0 && (
              <p className="text-[10px] opacity-90">{resetState.actions.join(" • ")}</p>
            )}
          </div>
        </div>
      )}

      {/* Loading State */}
      {isBusy && (
        <div className="rounded-xl border border-primary/40 bg-primary/10 px-3 py-2.5 text-xs flex items-center gap-2 text-primary font-semibold">
          <Loader2 className="h-4 w-4 animate-spin shrink-0" />
          <span>Đang tải: {loadingMsg}</span>
        </div>
      )}

      {/* Timeout / Error Recovery State */}
      {(stepStatus === "ERROR" || resetState.status === "ERROR") && (
        <div className="rounded-xl border border-rose-500/50 bg-rose-500/10 p-3 text-xs space-y-2">
          <div className="flex items-start gap-2 text-rose-500 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{stepError || resetState.message}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => void executeStepTransition(stepIdx, stepIdx === 0)}
              className="h-7 text-[11px] border-rose-500/40 text-rose-500 hover:bg-rose-500/10"
            >
              <RotateCcw className="h-3 w-3" />
              Thử lại
            </Button>
            {stepIdx < steps.length - 1 && (
              <Button
                size="sm"
                variant="outline"
                onClick={skipCurrentStep}
                className="h-7 text-[11px]"
              >
                <SkipForward className="h-3 w-3" />
                Bỏ qua bước
              </Button>
            )}
          </div>
        </div>
      )}

      <p className="text-xs text-muted-foreground leading-relaxed">{current.summary}</p>

      <div className="rounded-xl border bg-muted/40 p-3 text-xs space-y-1">
        <p className="font-bold text-primary flex items-center gap-1">
          <Sparkles className="h-3.5 w-3.5" />
          Thao tác trình diễn:
        </p>
        <p className="whitespace-pre-line leading-relaxed">{current.actionHint}</p>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            disabled={stepIdx === 0 || isBusy}
            onClick={() => void executeStepTransition(stepIdx - 1, false)}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Trước
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={stepIdx === steps.length - 1 || isBusy}
            onClick={() => void executeStepTransition(stepIdx + 1, false)}
          >
            Tiếp
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        {stepIdx === 0 ? (
          <Button
            size="sm"
            disabled={isBusy}
            onClick={() =>
              void executeStepTransition(1, resetState.status !== "DONE")
            }
          >
            {isBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <PlayCircle className="h-3.5 w-3.5" />
            )}
            Bắt đầu
          </Button>
        ) : (
          <Button
            size="sm"
            disabled={isBusy}
            onClick={() => void executeStepTransition(stepIdx, false)}
          >
            {isBusy ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Đang tải...
              </>
            ) : pathname === current.route ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                Đang ở trang này
              </>
            ) : (
              <>
                Đi tới bước {current.number}
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </Button>
        )}
      </div>
    </aside>
  );
}
