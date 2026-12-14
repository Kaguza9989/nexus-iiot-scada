"use client";

import * as React from "react";
import Link from "next/link";
import {
  FlaskConical,
  Play,
  Square,
  CheckCircle2,
  Clock,
  Loader2,
  FileCheck2,
  Download,
  Printer,
  X,
  QrCode,
} from "lucide-react";
import { BATCH_RECIPES } from "@/lib/recipes";
import type { ActiveBatchState } from "@/server/engine/plant-engine";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/providers";
import { useTelemetryStream } from "@/components/scada/telemetry-stream-context";

interface BatchHistoryRow {
  id: string;
  batchCode: string;
  lotNumber?: string;
  recipeName: string;
  targetTempC: number;
  targetPressureBar?: number;
  volumeLiters: number;
  peakTempC?: number;
  holdDurationSec?: number;
  haccpStatus?: string;
  haccpNote?: string | null;
  currentStageName: string;
  progressPct: number;
  status: string;
  startedByEmail: string;
  startedAt: string | Date;
  completedAt?: string | Date | null;
}

export function MesWorkspaceClient({
  initialBatches,
  initialActiveBatch,
  canControl,
}: {
  initialBatches: BatchHistoryRow[];
  initialActiveBatch: ActiveBatchState | null;
  canControl: boolean;
}) {
  const { toast } = useToast();
  const [batches, setBatches] = React.useState(initialBatches);
  const [activeBatch, setActiveBatch] = React.useState<ActiveBatchState | null>(initialActiveBatch);

  React.useEffect(() => {
    setBatches(initialBatches);
  }, [initialBatches]);

  React.useEffect(() => {
    setActiveBatch(initialActiveBatch);
  }, [initialActiveBatch]);
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const [certBatch, setCertBatch] = React.useState<BatchHistoryRow | null>(null);

  const reloadHistory = React.useCallback(async () => {
    const res = await fetch("/api/mes/batches");
    if (res.ok) {
      const json = (await res.json()) as {
        batches: BatchHistoryRow[];
        activeBatch: ActiveBatchState | null;
      };
      setBatches(json.batches);
      setActiveBatch(json.activeBatch);
    }
  }, []);

  const { snapshot: streamSnapshot } = useTelemetryStream();
  const prevStreamBatchIdRef = React.useRef<string | null>(initialActiveBatch?.id ?? null);

  // Sync real-time 4-stage progress from shared SSE context
  React.useEffect(() => {
    if (!streamSnapshot) return;
    const nextBatch = streamSnapshot.activeBatch;
    if (prevStreamBatchIdRef.current && !nextBatch) {
      void reloadHistory();
    }
    prevStreamBatchIdRef.current = nextBatch?.id ?? null;
    setActiveBatch(nextBatch);
  }, [streamSnapshot, reloadHistory]);

  async function handleStartBatch(recipeKey: string) {
    if (!canControl) {
      toast("Tài khoản VIEWER không có quyền kích hoạt Mẻ Sản Xuất MES.", "warning");
      return;
    }
    setBusyKey(recipeKey);
    try {
      const res = await fetch("/api/mes/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipeKey }),
      });
      const json = (await res.json()) as { activeBatch?: ActiveBatchState; error?: string };
      if (!res.ok || !json.activeBatch) {
        toast(json.error || "Không thể bắt đầu mẻ sản xuất.", "warning");
        return;
      }
      setActiveBatch(json.activeBatch);
      toast(
        `Đã khởi chạy Mẻ ${json.activeBatch.batchCode} (${json.activeBatch.lotNumber}) — Bộ điều khiển MES đang tự động điều phối Động cơ, Bơm & Van!`,
        "success"
      );
      await reloadHistory();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleAbortBatch() {
    if (!canControl) return;
    setBusyKey("ABORT");
    try {
      await fetch("/api/mes/batches/abort", { method: "POST" });
      toast("Đã dừng khẩn cấp mẻ sản xuất hiện tại.", "info");
      await reloadHistory();
    } finally {
      setBusyKey(null);
    }
  }

  const activeRecipe = activeBatch
    ? BATCH_RECIPES.find((r) => r.recipeKey === activeBatch.recipeKey)
    : null;

  return (
    <div className="space-y-6">
      <div>
        <Badge variant="default" className="mb-1">
          MES Batch &amp; HACCP Genealogy • Nhà máy Thực phẩm VSIP-02
        </Badge>
        <h1 className="text-2xl sm:text-3xl font-extrabold">
          Điều hành Mẻ Sản Xuất &amp; Truy xuất Lô HACCP (MES)
        </h1>
        <p className="text-sm text-muted-foreground">
          Bộ điều phối dây chuyền tự động thực thi 4 giai đoạn: Bơm nạp liệu → Gia nhiệt &amp; Giữ áp → Làm lạnh nhanh → Xả bồn hoàn tất và cấp hồ sơ kiểm định HACCP theo từng Lot.
        </p>
      </div>

      {/* Live 4-Stage Stepper */}
      {activeBatch && activeRecipe && (
        <Card className="border-cyan-500/50 bg-cyan-500/5">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="success">ĐANG CHẠY • {activeBatch.batchCode}</Badge>
                <Badge variant="outline" className="font-mono">
                  {activeBatch.lotNumber}
                </Badge>
                <span className="text-xs font-mono text-muted-foreground">
                  {activeBatch.volumeLiters} Lít • Mục tiêu {activeBatch.targetTempC}°C • Đỉnh: {activeBatch.peakTempC}°C ({activeBatch.holdDurationSec}s)
                </span>
              </div>
              <CardTitle className="mt-1.5">{activeBatch.recipeName}</CardTitle>
              <CardDescription>{activeBatch.stageDescription}</CardDescription>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-2xl font-extrabold text-cyan-400 font-mono">
                {activeBatch.progressPct}%
              </span>
              <Button
                variant="destructive"
                size="sm"
                disabled={!canControl || busyKey === "ABORT"}
                onClick={() => void handleAbortBatch()}
              >
                <Square className="h-3.5 w-3.5" />
                Hủy Mẻ
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="w-full h-3 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-500 to-emerald-500 transition-all duration-500"
                style={{ width: `${activeBatch.progressPct}%` }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {activeRecipe.stages.map((st, idx) => {
                const isDone = idx < activeBatch.currentStageIndex;
                const isCurr = idx === activeBatch.currentStageIndex;
                return (
                  <div
                    key={st.name}
                    className={`rounded-xl border p-3 text-xs space-y-1 transition ${
                      isCurr
                        ? "border-cyan-500 bg-cyan-500/15 shadow-sm"
                        : isDone
                        ? "border-emerald-500/40 bg-emerald-500/10"
                        : "opacity-60 bg-muted/20"
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>Bước {idx + 1}/4</span>
                      {isDone ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      ) : isCurr ? (
                        <Loader2 className="h-4 w-4 text-cyan-400 animate-spin" />
                      ) : (
                        <Clock className="h-4 w-4 text-muted-foreground" />
                      )}
                    </div>
                    <p className="font-bold text-foreground">{st.name}</p>
                    <p className="text-[11px] font-mono text-muted-foreground">
                      Biến tần {st.frequencyHz}Hz • Van {st.valvePercent}%
                    </p>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* 3 Recipes Selector */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {BATCH_RECIPES.map((rec) => (
          <Card key={rec.recipeKey} className="flex flex-col justify-between">
            <CardHeader>
              <div className="flex items-center justify-between">
                <FlaskConical className="h-6 w-6 text-cyan-500" />
                <Badge variant="outline">{rec.defaultVolumeLiters} Lít</Badge>
              </div>
              <CardTitle className="mt-2">{rec.recipeName}</CardTitle>
              <CardDescription>{rec.subtitle}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="text-xs space-y-1 rounded-xl border bg-muted/30 p-3">
                <p>• Nhiệt độ chuẩn: <strong>{rec.targetTempC}°C</strong></p>
                <p>• Áp suất mục tiêu: <strong>{rec.targetPressureBar} Bar</strong></p>
                <p>• Chu trình tự động: <strong>4 Giai đoạn liên hoàn</strong></p>
              </div>
              <Button
                className="w-full"
                disabled={!canControl || Boolean(activeBatch) || busyKey === rec.recipeKey}
                onClick={() => void handleStartBatch(rec.recipeKey)}
              >
                {busyKey === rec.recipeKey ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                {activeBatch ? "Đang có mẻ chạy..." : "Chạy Mẻ Sản Xuất"}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Batch History Table & HACCP Genealogy */}
      <Card>
        <CardHeader>
          <CardTitle>Lịch sử Lệnh Sản Xuất &amp; Truy xuất Lô HACCP ({batches.length} mẻ)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b uppercase text-muted-foreground">
                  <th className="py-3 px-3">Mã Lô (Lot) / Mẻ</th>
                  <th className="py-3 px-3">Công thức</th>
                  <th className="py-3 px-3 text-center">Thông số CCP</th>
                  <th className="py-3 px-3 text-center">Trạng thái</th>
                  <th className="py-3 px-3 text-center">Đánh giá HACCP</th>
                  <th className="py-3 px-3">Người vận hành</th>
                  <th className="py-3 px-3 text-right">Hồ sơ Chất lượng</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {batches.map((b) => {
                  const haccp = b.haccpStatus || "PENDING";
                  return (
                    <tr key={b.id} className="hover:bg-muted/40">
                      <td className="py-3 px-3 font-mono">
                        <p className="font-bold text-primary">{b.lotNumber || b.batchCode}</p>
                        <p className="text-[11px] text-muted-foreground">{b.batchCode} • {b.volumeLiters} L</p>
                      </td>
                      <td className="py-3 px-3 font-semibold">{b.recipeName}</td>
                      <td className="py-3 px-3 text-center font-mono">
                        <p className="font-bold">{b.peakTempC ?? 0}°C / {b.targetTempC}°C</p>
                        <p className="text-[11px] text-muted-foreground">Giữ nhiệt: {b.holdDurationSec ?? 0}s</p>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <Badge
                          variant={
                            b.status === "COMPLETED"
                              ? "success"
                              : b.status === "RUNNING"
                              ? "default"
                              : "destructive"
                          }
                        >
                          {b.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <Badge
                          variant={
                            haccp === "PASS"
                              ? "success"
                              : haccp === "HOLD"
                              ? "warning"
                              : "secondary"
                          }
                        >
                          {haccp}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-muted-foreground">
                        <p>{b.startedByEmail}</p>
                        <p suppressHydrationWarning className="text-[11px] font-mono">
                          {new Date(b.startedAt).toLocaleString("vi-VN")}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right space-x-1.5 whitespace-nowrap">
                        <Link href={`/trace/${b.id}`} target="_blank">
                          <Button size="sm" variant="outline" className="border-cyan-500/40 text-cyan-400">
                            <QrCode className="h-3.5 w-3.5" />
                            Hộ chiếu QR
                          </Button>
                        </Link>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setCertBatch(b)}
                        >
                          <FileCheck2 className="h-3.5 w-3.5" />
                          Chứng nhận
                        </Button>
                        <a href={`/api/mes/batches/${b.id}/export`}>
                          <Button size="sm" variant="secondary">
                            <Download className="h-3.5 w-3.5" />
                            CSV
                          </Button>
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Printable HACCP Batch Genealogy Certificate Modal */}
      {certBatch && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-2xl border bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b pb-3">
              <div>
                <Badge variant={certBatch.haccpStatus === "PASS" ? "success" : "warning"}>
                  HACCP BATCH GENEALOGY • {certBatch.haccpStatus || "PENDING"}
                </Badge>
                <h3 className="text-lg font-extrabold mt-1">
                  HỒ SƠ KIỂM ĐỊNH CHẤT LƯỢNG LÔ SẢN XUẤT
                </h3>
                <p className="text-xs text-muted-foreground">
                  Nhà máy Thực phẩm &amp; Đồ uống VSIP-02 (KCN VSIP Bình Dương)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCertBatch(null)}
                className="p-1 text-muted-foreground hover:text-foreground no-print"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border p-3 bg-muted/20">
                <span className="text-muted-foreground">Mã Lô (Lot Number)</span>
                <p className="font-mono font-bold text-primary text-sm mt-0.5">
                  {certBatch.lotNumber || certBatch.batchCode}
                </p>
              </div>
              <div className="rounded-xl border p-3 bg-muted/20">
                <span className="text-muted-foreground">Mã Mẻ / Thể tích</span>
                <p className="font-mono font-bold text-sm mt-0.5">
                  {certBatch.batchCode} • {certBatch.volumeLiters} Lít
                </p>
              </div>
              <div className="rounded-xl border p-3 bg-muted/20">
                <span className="text-muted-foreground">Công thức &amp; Ngưỡng CCP</span>
                <p className="font-bold mt-0.5">{certBatch.recipeName}</p>
                <p className="font-mono text-muted-foreground">Mục tiêu ≥ {certBatch.targetTempC}°C</p>
              </div>
              <div className="rounded-xl border p-3 bg-muted/20">
                <span className="text-muted-foreground">Thông số Thanh trùng Thực đạt</span>
                <p className="font-mono font-bold text-emerald-500 text-sm mt-0.5">
                  Đỉnh {certBatch.peakTempC ?? 0}°C • Giữ nhiệt {certBatch.holdDurationSec ?? 0}s
                </p>
              </div>
            </div>

            <div className="rounded-xl border p-3.5 text-xs space-y-1 bg-muted/10">
              <p className="font-bold uppercase text-muted-foreground">Kết luận Thẩm định QA/QC HACCP:</p>
              <p className="font-medium leading-relaxed">
                {certBatch.haccpNote || "Đang theo dõi thông số CCP trong quá trình thanh trùng."}
              </p>
              <p className="text-[11px] text-muted-foreground font-mono pt-1">
                Kỹ sư khởi tạo: {certBatch.startedByEmail} • Bắt đầu: {new Date(certBatch.startedAt).toLocaleString("vi-VN")}
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2 no-print">
              <a href={`/api/mes/batches/${certBatch.id}/export`}>
                <Button variant="outline">
                  <Download className="h-4 w-4" />
                  Tải CSV HACCP
                </Button>
              </a>
              <Button onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                In Giấy chứng nhận
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
