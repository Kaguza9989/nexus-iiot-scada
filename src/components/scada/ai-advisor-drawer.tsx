"use client";

import * as React from "react";
import {
  BrainCircuit,
  X,
  AlertTriangle,
  CheckCircle2,
  Wrench,
  RefreshCw,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/providers";

interface RootCauseItem {
  severity: "CRITICAL" | "WARNING" | "INFO";
  deviceCode: string;
  title: string;
  correlationEvidence: string;
  steps: string[];
  recommendedSpareParts: string;
}

interface DiagnosticsPayload {
  overallStatus: "CRITICAL" | "WARNING" | "OPTIMAL";
  confidencePct: number;
  headline: string;
  generatedAt: string;
  rootCauses: RootCauseItem[];
}

export function AiAdvisorDrawer({
  open,
  onClose,
  canOperate,
}: {
  open: boolean;
  onClose: () => void;
  canOperate: boolean;
}) {
  const { toast } = useToast();
  const [data, setData] = React.useState<DiagnosticsPayload | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [creatingTicketFor, setCreatingTicketFor] = React.useState<string | null>(null);

  const loadDiagnostics = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/analytics/diagnostics");
      if (res.ok) {
        setData((await res.json()) as DiagnosticsPayload);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (open) {
      void loadDiagnostics();
    }
  }, [open, loadDiagnostics]);

  async function handleQuickWorkOrder(item: RootCauseItem) {
    if (!canOperate) {
      toast("Tài khoản VIEWER không có quyền tạo phiếu bảo trì CMMS.", "warning");
      return;
    }
    setCreatingTicketFor(item.deviceCode);
    try {
      const res = await fetch("/api/cmms/work-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceCode: item.deviceCode,
          title: item.title.slice(0, 140),
          rootCause: item.correlationEvidence,
          spareParts: item.recommendedSpareParts,
          priority: item.severity === "CRITICAL" ? "URGENT" : "HIGH",
          source: "PREDICTIVE_AI",
        }),
      });
      if (res.ok) {
        toast(`Đã tạo Phiếu Bảo trì CMMS khẩn cho ${item.deviceCode}!`, "success");
      } else {
        const json = (await res.json()) as { error?: string };
        toast(json.error || "Không thể tạo phiếu bảo trì.", "warning");
      }
    } finally {
      setCreatingTicketFor(null);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex justify-end bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-lg bg-card border-l h-full flex flex-col shadow-2xl">
        <div className="p-5 border-b flex items-center justify-between gap-3 bg-muted/30">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center border border-indigo-500/30">
              <BrainCircuit className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base">ARIA — Chẩn đoán Nguyên nhân Gốc rễ</h3>
              <p className="text-xs text-muted-foreground">
                Phân tích tương quan đa cảm biến thời gian thực (VSIP-02)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              size="icon"
              variant="outline"
              onClick={() => void loadDiagnostics()}
              disabled={loading}
              title="Phân tích lại"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
            <Button size="icon" variant="ghost" onClick={onClose}>
              <X className="h-5 w-5" />
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading && !data ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Đang tương quan tín hiệu 8 thiết bị...
            </div>
          ) : data ? (
            <>
              <div
                className={`rounded-2xl border p-4 space-y-1.5 ${
                  data.overallStatus === "CRITICAL"
                    ? "border-rose-500/50 bg-rose-500/10"
                    : data.overallStatus === "WARNING"
                    ? "border-amber-500/50 bg-amber-500/10"
                    : "border-emerald-500/40 bg-emerald-500/10"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge
                    variant={
                      data.overallStatus === "CRITICAL"
                        ? "destructive"
                        : data.overallStatus === "WARNING"
                        ? "warning"
                        : "success"
                    }
                  >
                    Độ tin cậy AI: {data.confidencePct}%
                  </Badge>
                  <span className="text-[11px] font-mono text-muted-foreground">
                    {new Date(data.generatedAt).toLocaleTimeString("vi-VN")}
                  </span>
                </div>
                <p className="font-bold text-sm pt-1">{data.headline}</p>
              </div>

              <div className="space-y-4">
                {data.rootCauses.map((rc, idx) => (
                  <div key={idx} className="rounded-2xl border bg-muted/20 p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              rc.severity === "CRITICAL"
                                ? "destructive"
                                : rc.severity === "WARNING"
                                ? "warning"
                                : "success"
                            }
                            className="text-[10px]"
                          >
                            {rc.severity === "CRITICAL" ? (
                              <ShieldAlert className="h-3 w-3" />
                            ) : rc.severity === "WARNING" ? (
                              <AlertTriangle className="h-3 w-3" />
                            ) : (
                              <CheckCircle2 className="h-3 w-3" />
                            )}
                            {rc.deviceCode}
                          </Badge>
                        </div>
                        <h4 className="font-bold text-sm leading-snug">{rc.title}</h4>
                      </div>
                    </div>

                    <p className="text-xs font-mono text-primary bg-background/80 rounded-xl p-2.5 border">
                      {rc.correlationEvidence}
                    </p>

                    <div className="space-y-1">
                      <p className="text-[11px] font-bold uppercase text-muted-foreground">
                        Hướng dẫn khắc phục SOP:
                      </p>
                      <ul className="space-y-1 text-xs text-muted-foreground">
                        {rc.steps.map((st, sIdx) => (
                          <li key={sIdx}>
                            {sIdx + 1}. {st}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-2 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="text-[11px] text-muted-foreground">
                        Vật tư: <strong className="text-foreground">{rc.recommendedSpareParts}</strong>
                      </span>
                      {rc.severity !== "INFO" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!canOperate || creatingTicketFor === rc.deviceCode}
                          onClick={() => void handleQuickWorkOrder(rc)}
                          className="shrink-0"
                        >
                          <Wrench className="h-3.5 w-3.5" />
                          Tạo Phiếu CMMS
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
