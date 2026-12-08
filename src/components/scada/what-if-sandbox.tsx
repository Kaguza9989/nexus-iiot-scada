"use client";

import * as React from "react";
import {
  Sparkles,
  Play,
  Flame,
  Zap,
  AlertTriangle,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts";
import type { WhatIfResult } from "@/server/engine/plant-engine";
import { formatVnd } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/providers";

export function WhatIfSandbox() {
  const { toast } = useToast();
  const [productionLoadPct, setProductionLoadPct] = React.useState(115);
  const [ambientTempC, setAmbientTempC] = React.useState(38);
  const [usePidAuto, setUsePidAuto] = React.useState(true);
  const [valveOverridePct, setValveOverridePct] = React.useState(35);
  const [tariffType, setTariffType] = React.useState<"NORMAL" | "PEAK">("PEAK");
  const [running, setRunning] = React.useState(false);
  const [result, setResult] = React.useState<WhatIfResult | null>(null);

  async function runSimulation(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setRunning(true);
    try {
      const res = await fetch("/api/analytics/what-if", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productionLoadPct: Number(productionLoadPct),
          ambientTempC: Number(ambientTempC),
          usePidAuto,
          valveOverridePct: usePidAuto ? undefined : Number(valveOverridePct),
          tariffType,
        }),
      });
      const json = (await res.json()) as { result?: WhatIfResult; error?: string };
      if (!res.ok || !json.result) {
        toast(json.error || "Không thể chạy mô phỏng What-If.", "warning");
        return;
      }
      setResult(json.result);
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      <Card className="xl:col-span-4 border-indigo-500/35">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-indigo-400">
            <Sparkles className="h-5 w-5" />
            Digital Twin &quot;What-If&quot; Stress-Test
          </CardTitle>
          <CardDescription>
            Mô phỏng nhanh 60 chu kỳ vật lý trong 1 giây trước khi áp dụng thông số xuống dây chuyền thật.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void runSimulation(e)} className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-bold">
                <span>Tải sản xuất mục tiêu (%)</span>
                <span className="font-mono text-primary">{productionLoadPct}%</span>
              </div>
              <input
                type="range"
                min={60}
                max={145}
                value={productionLoadPct}
                onChange={(e) => setProductionLoadPct(Number(e.target.value))}
                className="w-full accent-indigo-500 cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-bold">
                <span>Nhiệt độ môi trường xưởng (°C)</span>
                <span className="font-mono text-amber-500">{ambientTempC}°C</span>
              </div>
              <input
                type="range"
                min={18}
                max={46}
                value={ambientTempC}
                onChange={(e) => setAmbientTempC(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>

            <div className="rounded-xl border p-3 space-y-2.5 bg-muted/20">
              <label className="flex items-center justify-between text-xs font-bold cursor-pointer">
                <span>Sử dụng Vòng kín PID Auto</span>
                <input
                  type="checkbox"
                  checked={usePidAuto}
                  onChange={(e) => setUsePidAuto(e.target.checked)}
                  className="accent-cyan-500 h-4 w-4"
                />
              </label>
              {!usePidAuto && (
                <div>
                  <label className="text-[11px] font-semibold text-muted-foreground">
                    Độ mở Van cố định (%)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={valveOverridePct}
                    onChange={(e) => setValveOverridePct(Number(e.target.value))}
                    className="mt-1 h-8 text-xs"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="text-xs font-bold uppercase text-muted-foreground">
                Khung giờ Biểu giá Điện EVN
              </label>
              <Select
                value={tariffType}
                onChange={(e) => setTariffType(e.target.value as "NORMAL" | "PEAK")}
                className="mt-1"
              >
                <option value="NORMAL">Bình thường (1.833 đ/kWh)</option>
                <option value="PEAK">Cao điểm (3.398 đ/kWh)</option>
              </Select>
            </div>

            <Button type="submit" disabled={running} className="w-full font-bold">
              {running ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              Chạy Mô phỏng 60 Chu kỳ
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="xl:col-span-8">
        <CardHeader>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <CardTitle className="flex items-center gap-2">
              <Flame className="h-5 w-5 text-amber-500" />
              Báo cáo Dự báo Rủi ro &amp; Chi phí Vận hành
            </CardTitle>
            {result && (
              <Badge variant={result.wouldTripInterlock ? "destructive" : "success"}>
                {result.wouldTripInterlock
                  ? `NGUY CƠ TRIP Ở CHU KỲ ${result.estimatedTripCycle}`
                  : "TRONG NGƯỠNG AN TOÀN"}
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {!result ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Điều chỉnh thông số kịch bản bên trái (ví dụ: Tải 115%, Trưa nắng 38°C) và bấm <strong>Chạy Mô phỏng 60 Chu kỳ</strong> để xem dự báo nhiệt độ, nguy cơ Interlock và chi phí điện năng.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border p-3 bg-muted/20">
                  <span className="text-[11px] text-muted-foreground font-semibold">Nhiệt độ đỉnh dự kiến</span>
                  <p className={`text-xl font-extrabold font-mono mt-1 ${result.peakMotorTempC >= 90 ? "text-rose-500" : "text-cyan-400"}`}>
                    {result.peakMotorTempC}°C
                  </p>
                </div>
                <div className="rounded-xl border p-3 bg-muted/20">
                  <span className="text-[11px] text-muted-foreground font-semibold">Nguy cơ Interlock</span>
                  <p className={`text-xl font-extrabold font-mono mt-1 ${result.interlockRiskPct >= 60 ? "text-rose-500" : "text-emerald-500"}`}>
                    {result.interlockRiskPct}%
                  </p>
                </div>
                <div className="rounded-xl border p-3 bg-muted/20">
                  <span className="text-[11px] text-muted-foreground font-semibold">Điện tăng thêm (1h)</span>
                  <p className="text-xl font-extrabold font-mono mt-1 text-amber-400">
                    +{result.additionalEnergyKwh} kWh
                  </p>
                </div>
                <div className="rounded-xl border p-3 bg-muted/20">
                  <span className="text-[11px] text-muted-foreground font-semibold">Chi phí điện tăng thêm</span>
                  <p className="text-lg font-extrabold font-mono mt-1">
                    +{formatVnd(result.additionalCostVnd)}
                  </p>
                </div>
              </div>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={result.trajectory}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="cycle" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} domain={[30, 110]} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        borderColor: "#334155",
                        borderRadius: "10px",
                        fontSize: "12px",
                      }}
                    />
                    <ReferenceLine y={95} stroke="#ef4444" strokeDasharray="4 4" label={{ value: "Trip 95°C", fill: "#ef4444", fontSize: 10 }} />
                    <Line type="monotone" dataKey="temperatureC" name="Nhiệt động cơ (°C)" stroke="#f59e0b" strokeWidth={2.5} dot={false} />
                    <Line type="monotone" dataKey="valvePct" name="Van làm mát (%)" stroke="#06b6d4" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="rounded-xl border p-3.5 bg-muted/20 space-y-1.5 text-xs">
                <p className="font-bold flex items-center gap-1.5 text-primary">
                  <Zap className="h-4 w-4" />
                  Khuyến nghị Tối ưu Kỹ thuật trước khi áp dụng thật:
                </p>
                {result.recommendations.map((rec) => (
                  <p key={rec} className="flex items-start gap-2 text-muted-foreground">
                    {result.wouldTripInterlock ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    )}
                    <span>{rec}</span>
                  </p>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
