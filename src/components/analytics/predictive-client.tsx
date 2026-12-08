"use client";

import * as React from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { Activity, Gauge, ShieldCheck, AlertTriangle, Wrench, RefreshCw, Plus } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/providers";

interface PredictivePayload {
  timeSeries: Array<{
    time: string;
    temperatureC: number;
    vibrationMmS: number;
    rpm: number;
    pressureBar: number;
    flowRateLpm: number;
    pm25UgM3: number;
    coPpm: number;
    phLevel: number;
  }>;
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
  oee: {
    oeePct: number;
    availabilityPct: number;
    performancePct: number;
    qualityPct: number;
    criticalAlarms: number;
  };
}

const OscilloscopeCharts = React.memo(function OscilloscopeCharts({
  timeSeries,
}: {
  timeSeries: PredictivePayload["timeSeries"];
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Activity className="h-4 w-4 text-cyan-500" />
            Dao động Nhiệt độ (°C) &amp; Độ rung (mm/s) — MTR-01
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={timeSeries}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    borderRadius: "10px",
                    color: "#f8fafc",
                    fontSize: "12px",
                  }}
                />
                <Legend />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="temperatureC"
                  name="Nhiệt độ (°C)"
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="vibrationMmS"
                  name="Độ rung (mm/s)"
                  stroke="#06b6d4"
                  strokeWidth={2.5}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Activity className="h-4 w-4 text-emerald-500" />
            Môi trường Nhà xưởng: Bụi PM2.5, CO &amp; Nước thải pH
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={timeSeries}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    borderRadius: "10px",
                    color: "#f8fafc",
                    fontSize: "12px",
                  }}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="pm25UgM3"
                  name="PM2.5 (µg/m³)"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="coPpm"
                  name="Khí CO (ppm)"
                  stroke="#f43f5e"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="phLevel"
                  name="pH Nước thải"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
});

export function PredictiveAnalyticsClient({ initialData }: { initialData: PredictivePayload }) {
  const { toast } = useToast();
  const [data, setData] = React.useState(initialData);
  const [refreshing, setRefreshing] = React.useState(false);
  const [creatingWo, setCreatingWo] = React.useState(false);

  React.useEffect(() => {
    setData(initialData);
  }, [initialData]);

  async function handleCreateBearingWorkOrder() {
    setCreatingWo(true);
    try {
      const res = await fetch("/api/cmms/work-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceCode: "MTR-01",
          title: "Bảo trì dự đoán vòng bi MTR-01 theo phân tích ISO 10816",
          rootCause: `Sức khỏe vòng bi ${data.predictive.bearingHealthPct}%, độ rung ${data.predictive.latestVib} mm/s (Z-Score ${data.predictive.zScoreVib}σ).`,
          spareParts: "Vòng bi SKF 6308, Mỡ chịu nhiệt Mobilith SHC 100",
          priority: data.predictive.bearingHealthPct < 60 ? "URGENT" : "HIGH",
          source: "PREDICTIVE_AI",
        }),
      });
      if (res.ok) {
        toast("Đã tạo Phiếu Bảo Trì CMMS cho vòng bi MTR-01!", "success");
      } else {
        const json = (await res.json()) as { error?: string };
        toast(json.error || "Không thể tạo phiếu CMMS.", "warning");
      }
    } finally {
      setCreatingWo(false);
    }
  }

  const reload = React.useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/analytics/predictive");
      if (res.ok) {
        setData((await res.json()) as PredictivePayload);
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    const id = setInterval(() => void reload(), 5000);
    return () => clearInterval(id);
  }, [reload]);

  const { predictive, oee, timeSeries } = data;
  const isDanger = predictive.bearingHealthPct < 60 || predictive.latestVib >= 6.0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Badge variant="default" className="mb-1">
            ISO 10816 &amp; OEE Analytics
          </Badge>
          <h1 className="text-2xl font-extrabold">
            Telemetry Thời gian thực &amp; Bảo trì Dự đoán
          </h1>
          <p className="text-sm text-muted-foreground">
            Phân tích chuỗi thời gian từ Database phát hiện sớm mòn vòng bi &amp; đo hiệu suất OEE toàn dây chuyền.
          </p>
        </div>
        <Button variant="outline" onClick={() => void reload()} disabled={refreshing}>
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          Làm mới dữ liệu
        </Button>
      </div>

      {/* Predictive Maintenance + OEE Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className={`lg:col-span-7 ${isDanger ? "border-rose-500/60 bg-rose-500/5" : ""}`}>
          <CardHeader>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <CardTitle className="flex items-center gap-2">
                <Wrench className="h-5 w-5 text-primary" />
                Chẩn đoán Vòng bi &amp; Bảo trì Dự đoán (MTR-01)
              </CardTitle>
              <div className="flex items-center gap-2">
                <Badge variant={isDanger ? "destructive" : "success"}>
                  {predictive.isoZone}
                </Badge>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={creatingWo}
                  onClick={() => void handleCreateBearingWorkOrder()}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tạo Phiếu CMMS
                </Button>
              </div>
            </div>
            <CardDescription>{predictive.predictiveSummary}</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border bg-background/70 p-3">
              <p className="text-[11px] text-muted-foreground">Sức khỏe Vòng bi</p>
              <p className={`text-2xl font-extrabold mt-1 tabular-nums ${isDanger ? "text-rose-500" : "text-emerald-500"}`}>
                {predictive.bearingHealthPct}%
              </p>
            </div>
            <div className="rounded-xl border bg-background/70 p-3">
              <p className="text-[11px] text-muted-foreground">Độ rung hiện tại</p>
              <p className="text-2xl font-extrabold mt-1 tabular-nums">
                {predictive.latestVib} <span className="text-xs font-normal">mm/s</span>
              </p>
            </div>
            <div className="rounded-xl border bg-background/70 p-3">
              <p className="text-[11px] text-muted-foreground">Z-Score Bất thường</p>
              <p className="text-2xl font-extrabold mt-1 tabular-nums">{predictive.zScoreVib}σ</p>
            </div>
            <div className="rounded-xl border bg-background/70 p-3">
              <p className="text-[11px] text-muted-foreground">Tuổi thọ dự kiến (RUL)</p>
              <p className="text-2xl font-extrabold mt-1 text-amber-500 tabular-nums">
                {predictive.estimatedRulHours}h
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Gauge className="h-5 w-5 text-emerald-500" />
              Hiệu suất Thiết bị Tổng thể (OEE)
            </CardTitle>
            <CardDescription>
              OEE = Khả dụng (A) × Hiệu suất tốc độ (P) × Chất lượng vận hành (Q)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-4xl font-extrabold text-primary tabular-nums">{oee.oeePct}%</span>
              <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
                {oee.criticalAlarms > 0 ? (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                    {oee.criticalAlarms} cảnh báo Critical
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                    Ổn định
                  </>
                )}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-lg border p-2">
                <p className="text-muted-foreground">Availability</p>
                <p className="font-extrabold text-sm mt-0.5 tabular-nums">{oee.availabilityPct}%</p>
              </div>
              <div className="rounded-lg border p-2">
                <p className="text-muted-foreground">Performance</p>
                <p className="font-extrabold text-sm mt-0.5 tabular-nums">{oee.performancePct}%</p>
              </div>
              <div className="rounded-lg border p-2">
                <p className="text-muted-foreground">Quality</p>
                <p className="font-extrabold text-sm mt-0.5 tabular-nums">{oee.qualityPct}%</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Oscilloscope Charts */}
      <OscilloscopeCharts timeSeries={timeSeries} />
    </div>
  );
}
