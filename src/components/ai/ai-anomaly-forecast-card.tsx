"use client";

import * as React from "react";
import Link from "next/link";
import {
  BrainCircuit,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Activity,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import { QCVN_THRESHOLDS } from "@/lib/utils";
import type { PlantSnapshot } from "@/server/engine/plant-engine";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface PredictiveApiResult {
  predictive: {
    bearingHealthPct: number;
    latestVib: number;
    latestTemp: number;
    zScoreVib: number;
    thermalSlope: number;
    isoZone: string;
    estimatedRulHours: number;
    predictiveSummary: string;
  };
}

export function AiAnomalyForecastCard({
  snapshot,
  id,
}: {
  snapshot: PlantSnapshot;
  id?: string;
}) {
  const [data, setData] = React.useState<PredictiveApiResult["predictive"] | null>(null);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    setLoading(true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch("/api/analytics/predictive", {
        cache: "no-store",
        signal: controller.signal,
      });
      if (res.ok) {
        const json = (await res.json()) as PredictiveApiResult;
        setData(json.predictive);
      }
    } catch {
      // Keep previous data or fallback gracefully
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 10_000);
    return () => clearInterval(timer);
  }, [load]);

  const motor = snapshot.devices.find((d) => d.deviceCode === "MTR-01");
  const pm25 = snapshot.devices.find((d) => d.deviceCode === "ENV-PM25")?.metrics.pm25UgM3 ?? 24;
  const co = snapshot.devices.find((d) => d.deviceCode === "ENV-GAS")?.metrics.coPpm ?? 8;
  const ph = snapshot.devices.find((d) => d.deviceCode === "ENV-WW")?.metrics.phLevel ?? 7.1;

  const liveTemp = motor?.metrics.temperatureC ?? data?.latestTemp ?? 62;
  const liveVib = motor?.metrics.vibrationMmS ?? data?.latestVib ?? 2.2;
  const slope = data?.thermalSlope ?? 0;
  const predictedTemp15m = Number((liveTemp + slope * 1.5).toFixed(1));
  const envAnomalies: string[] = [];
  if (pm25 > QCVN_THRESHOLDS.pm25Max) envAnomalies.push(`PM2.5 (${pm25} µg/m³)`);
  if (co > QCVN_THRESHOLDS.coMax) envAnomalies.push(`CO (${co} ppm)`);
  if (ph < QCVN_THRESHOLDS.phMin || ph > QCVN_THRESHOLDS.phMax) envAnomalies.push(`pH (${ph})`);

  const isAnomaly =
    Math.abs(data?.zScoreVib ?? 0) >= 2 ||
    liveVib >= 4.5 ||
    liveTemp >= 85 ||
    envAnomalies.length > 0;

  return (
    <Card id={id} className={isAnomaly ? "border-amber-500/60 bg-amber-500/5" : "border-indigo-500/35"}>
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <Badge variant={isAnomaly ? "warning" : "default"}>
              <BrainCircuit className="h-3.5 w-3.5" />
              AI Ứng dụng • Anomaly &amp; Forecast
            </Badge>
            <Badge variant={isAnomaly ? "destructive" : "success"}>
              {isAnomaly ? "Phát hiện Bất thường" : "Vận hành Bình thường"}
            </Badge>
          </div>
          <CardTitle className="text-base sm:text-lg">
            Phát hiện Bất thường Đa cảm biến &amp; Dự báo Xu hướng Ngắn hạn
          </CardTitle>
          <CardDescription>
            Phân tích Z-Score độ rung ISO 10816, độ dốc nhiệt động cơ và sai lệch QCVN môi trường theo thời gian thực.
          </CardDescription>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Cập nhật
          </Button>
          <Link href="/analytics">
            <Button size="sm" variant="outline">
              Chi tiết OEE
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl border bg-card p-3 space-y-1">
            <span className="text-muted-foreground flex items-center gap-1">
              <Activity className="h-3.5 w-3.5 text-cyan-500" />
              Z-Score Độ rung (MTR-01)
            </span>
            <p className="text-xl font-extrabold font-mono tabular-nums">
              {data ? data.zScoreVib : "—"} σ
            </p>
            <p className="text-[11px] text-muted-foreground">
              {liveVib.toFixed(2)} mm/s • {data?.isoZone ?? "ZONE_A_GOOD"}
            </p>
          </div>

          <div className="rounded-xl border bg-card p-3 space-y-1">
            <span className="text-muted-foreground flex items-center gap-1">
              <TrendingUp className="h-3.5 w-3.5 text-amber-500" />
              Dự báo Nhiệt độ (+15p)
            </span>
            <p className="text-xl font-extrabold font-mono tabular-nums text-amber-500">
              {predictedTemp15m}°C
            </p>
            <p className="text-[11px] text-muted-foreground">
              Độ dốc nhiệt: {slope >= 0 ? `+${slope}` : slope} °C/chu kỳ
            </p>
          </div>

          <div className="rounded-xl border bg-card p-3 space-y-1">
            <span className="text-muted-foreground">Độ khỏe Vòng bi &amp; RUL</span>
            <p className="text-xl font-extrabold font-mono tabular-nums text-emerald-500">
              {data?.bearingHealthPct ?? 95}%
            </p>
            <p className="text-[11px] text-muted-foreground">
              Tuổi thọ dự kiến: ~{data?.estimatedRulHours ?? 1420} giờ
            </p>
          </div>

          <div className="rounded-xl border bg-card p-3 space-y-1">
            <span className="text-muted-foreground">Bất thường Môi trường</span>
            <p className={`text-base font-extrabold mt-0.5 ${envAnomalies.length > 0 ? "text-rose-500" : "text-emerald-500"}`}>
              {envAnomalies.length > 0 ? `${envAnomalies.length} chỉ số vượt` : "0 bất thường"}
            </p>
            <p className="text-[11px] text-muted-foreground truncate">
              {envAnomalies.length > 0 ? envAnomalies.join(", ") : "PM2.5, CO, pH ổn định"}
            </p>
          </div>
        </div>

        <div className="rounded-xl border bg-muted/30 p-3 text-xs flex items-start gap-2.5">
          {isAnomaly ? (
            <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
          )}
          <p className="leading-relaxed">
            <strong>Nhận định AI:</strong>{" "}
            {data?.predictiveSummary ||
              "Hệ thống đang theo dõi chuỗi thời gian 1s để phát hiện sớm lệch chuẩn cơ điện và môi trường."}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
