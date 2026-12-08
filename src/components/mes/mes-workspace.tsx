"use client";

import * as React from "react";
import { FlaskConical, Play, Square, CheckCircle2, Clock, Loader2 } from "lucide-react";
import { BATCH_RECIPES } from "@/lib/recipes";
import type { ActiveBatchState, PlantSnapshot } from "@/server/engine/plant-engine";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/providers";

interface BatchHistoryRow {
  id: string;
  batchCode: string;
  recipeName: string;
  targetTempC: number;
  volumeLiters: number;
  currentStageName: string;
  progressPct: number;
  status: string;
  startedByEmail: string;
  startedAt: string | Date;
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
  const [busyKey, setBusyKey] = React.useState<string | null>(null);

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

  // Listen to SSE for real-time 4-stage progress
  React.useEffect(() => {
    const es = new EventSource("/api/telemetry/stream");
    es.onmessage = (e) => {
      try {
        const snap = JSON.parse(e.data) as PlantSnapshot;
        setActiveBatch((prev) => {
          if (prev && !snap.activeBatch) {
            void reloadHistory();
          }
          return snap.activeBatch;
        });
      } catch {
        // ignore
      }
    };
    return () => es.close();
  }, [reloadHistory]);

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
        `Đã khởi chạy Mẻ ${json.activeBatch.batchCode} — Virtual PLC đang tự động điều phối Động cơ, Bơm & Van!`,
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
          MES Batch Recipe Execution • Nhà máy Thực phẩm VSIP-02
        </Badge>
        <h1 className="text-2xl sm:text-3xl font-extrabold">
          Điều hành Mẻ Sản Xuất Tự Động theo Công Thức (MES)
        </h1>
        <p className="text-sm text-muted-foreground">
          Khi chạy một công thức, Virtual PLC tự động điều phối 4 giai đoạn: Bơm nạp liệu → Gia nhiệt &amp; Giữ áp → Làm lạnh nhanh → Xả bồn hoàn tất.
        </p>
      </div>

      {/* Live 4-Stage Stepper */}
      {activeBatch && activeRecipe && (
        <Card className="border-cyan-500/50 bg-cyan-500/5">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Badge variant="success">ĐANG CHẠY • {activeBatch.batchCode}</Badge>
                <span className="text-xs font-mono text-muted-foreground">
                  {activeBatch.volumeLiters} Lít • Mục tiêu {activeBatch.targetTempC}°C / {activeBatch.targetPressureBar} Bar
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

      {/* Batch History Table */}
      <Card>
        <CardHeader>
          <CardTitle>Lịch sử Lệnh Sản Xuất (Prisma DB • {batches.length} mẻ)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b uppercase text-muted-foreground">
                  <th className="py-3 px-3">Mã Mẻ</th>
                  <th className="py-3 px-3">Công thức</th>
                  <th className="py-3 px-3 text-center">Dung tích</th>
                  <th className="py-3 px-3 text-center">Tiến độ</th>
                  <th className="py-3 px-3 text-center">Trạng thái</th>
                  <th className="py-3 px-3">Người vận hành</th>
                  <th className="py-3 px-3 text-right">Thời gian</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {batches.map((b) => (
                  <tr key={b.id} className="hover:bg-muted/40">
                    <td className="py-3 px-3 font-mono font-bold text-primary">{b.batchCode}</td>
                    <td className="py-3 px-3 font-semibold">{b.recipeName}</td>
                    <td className="py-3 px-3 text-center font-mono">{b.volumeLiters} L</td>
                    <td className="py-3 px-3 text-center font-bold">{b.progressPct}%</td>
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
                    <td className="py-3 px-3 text-muted-foreground">{b.startedByEmail}</td>
                    <td className="py-3 px-3 text-right font-mono">
                      {new Date(b.startedAt).toLocaleString("vi-VN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
