"use client";

import * as React from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  ReferenceLine,
} from "recharts";
import {
  Wind,
  ThermometerSnowflake,
  Droplets,
  CloudFog,
  Download,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Calendar,
  Wifi,
  WifiOff,
  Loader2,
  Database,
} from "lucide-react";
import { QCVN_THRESHOLDS } from "@/lib/utils";
import type { PlantSnapshot } from "@/server/engine/plant-engine";
import { useTelemetryStream } from "@/components/scada/telemetry-stream-context";
import { DataSourceBanner } from "@/components/scada/data-source-banner";
import { AiAnomalyForecastCard } from "@/components/ai/ai-anomaly-forecast-card";
import { ConfirmActionModal } from "@/components/ui/confirm-action-modal";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/providers";

export interface EnvironmentHistoryPayload {
  from: string;
  to: string;
  totalMatched: number;
  chartSeries: Array<{
    timestamp: string;
    time: string;
    pm25UgM3: number | null;
    coPpm: number | null;
    nh3Ppm: number | null;
    temperatureC: number | null;
    humidityPct: number | null;
    phLevel: number | null;
    wastewaterFlowLpm: number | null;
  }>;
  records: Array<{
    id: string;
    deviceCode: string;
    source: string;
    pm25UgM3: number | null;
    coPpm: number | null;
    nh3Ppm: number | null;
    temperatureC: number | null;
    humidityPct: number | null;
    phLevel: number | null;
    wastewaterFlowLpm: number | null;
    recordedAt: string;
  }>;
}

type LevelState = "SAFE" | "WARNING" | "DANGER";

function getLevelBadge(level: LevelState) {
  if (level === "DANGER") {
    return {
      label: "Nguy hiểm",
      variant: "destructive" as const,
      cardClass: "border-rose-500/60 bg-rose-500/5",
      barClass: "bg-rose-500",
      textClass: "text-rose-500",
    };
  }
  if (level === "WARNING") {
    return {
      label: "Cảnh báo",
      variant: "warning" as const,
      cardClass: "border-amber-500/60 bg-amber-500/5",
      barClass: "bg-amber-500",
      textClass: "text-amber-500",
    };
  }
  return {
    label: "An toàn",
    variant: "success" as const,
    cardClass: "border-emerald-500/40 bg-emerald-500/5",
    barClass: "bg-emerald-500",
    textClass: "text-emerald-500",
  };
}

function classifyMaxThreshold(val: number, warnAt: number, dangerAt: number): LevelState {
  if (val > dangerAt) return "DANGER";
  if (val >= warnAt) return "WARNING";
  return "SAFE";
}

function classifyPh(ph: number): LevelState {
  if (ph < QCVN_THRESHOLDS.phMin || ph > QCVN_THRESHOLDS.phMax) return "DANGER";
  if (ph < 6.4 || ph > 8.6) return "WARNING";
  return "SAFE";
}

function classifyColdTemp(temp: number): LevelState {
  if (temp > -12) return "DANGER";
  if (temp > -15.5) return "WARNING";
  return "SAFE";
}

const EnvironmentCharts = React.memo(function EnvironmentCharts({
  chartSeries,
}: {
  chartSeries: EnvironmentHistoryPayload["chartSeries"];
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CloudFog className="h-4 w-4 text-cyan-500" />
            Xu hướng Bụi mịn PM2.5 &amp; Khí độc (CO, NH₃)
          </CardTitle>
          <CardDescription>
            Ngưỡng QCVN 05:2023 / OSHA: PM2.5 ≤ {QCVN_THRESHOLDS.pm25Max} µg/m³ • CO ≤ {QCVN_THRESHOLDS.coMax} ppm
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartSeries}>
                <defs>
                  <linearGradient id="pm25Fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="coFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                  </linearGradient>
                </defs>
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
                <ReferenceLine
                  y={QCVN_THRESHOLDS.pm25Max}
                  stroke="#f59e0b"
                  strokeDasharray="4 4"
                  label={{ value: "PM2.5 Max", fill: "#f59e0b", fontSize: 10 }}
                />
                <ReferenceLine
                  y={QCVN_THRESHOLDS.coMax}
                  stroke="#ef4444"
                  strokeDasharray="4 4"
                  label={{ value: "CO Max", fill: "#ef4444", fontSize: 10 }}
                />
                <Area
                  type="monotone"
                  dataKey="pm25UgM3"
                  name="PM2.5 (µg/m³)"
                  stroke="#06b6d4"
                  fill="url(#pm25Fill)"
                  strokeWidth={2}
                  connectNulls
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="coPpm"
                  name="Khí CO (ppm)"
                  stroke="#f43f5e"
                  fill="url(#coFill)"
                  strokeWidth={2}
                  connectNulls
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="nh3Ppm"
                  name="Khí NH₃ (ppm)"
                  stroke="#a855f7"
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Droplets className="h-4 w-4 text-emerald-500" />
            Xu hướng Kho lạnh (°C, Độ ẩm %) &amp; Nước thải (pH)
          </CardTitle>
          <CardDescription>
            QCVN 40:2011 Cột A: pH {QCVN_THRESHOLDS.phMin}–{QCVN_THRESHOLDS.phMax} • Kho lạnh &lt; -14°C
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartSeries}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fontSize: 11 }} />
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
                  dataKey="phLevel"
                  name="Độ pH"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={false}
                  connectNulls
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="temperatureC"
                  name="Nhiệt độ Kho lạnh (°C)"
                  stroke="#38bdf8"
                  strokeWidth={2.5}
                  dot={false}
                  connectNulls
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="humidityPct"
                  name="Độ ẩm (%)"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  dot={false}
                  connectNulls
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

const RANGE_PRESETS = [
  { key: "15m", label: "15 phút" },
  { key: "1h", label: "1 giờ" },
  { key: "6h", label: "6 giờ" },
  { key: "24h", label: "24 giờ" },
  { key: "7d", label: "7 ngày" },
  { key: "custom", label: "Tùy chọn" },
];

export function EnvironmentWorkspaceClient({
  initialHistory,
  initialSnapshot,
  canControl = false,
}: {
  initialHistory: EnvironmentHistoryPayload;
  initialSnapshot: PlantSnapshot;
  canControl?: boolean;
}) {
  const { toast } = useToast();
  const { snapshot: streamSnapshot, status: streamStatus, pushSnapshot } = useTelemetryStream();
  const snapshot = streamSnapshot ?? initialSnapshot;

  const [history, setHistory] = React.useState<EnvironmentHistoryPayload>(initialHistory);
  const [range, setRange] = React.useState<string>("24h");
  const [deviceCode, setDeviceCode] = React.useState<string>("ALL");
  const [customFrom, setCustomFrom] = React.useState<string>("");
  const [customTo, setCustomTo] = React.useState<string>("");
  const [loading, setLoading] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [faultBusy, setFaultBusy] = React.useState(false);
  const [confirmFaultOpen, setConfirmFaultOpen] = React.useState(false);

  async function runEnvFaultAction(faultType: "TOXIC_GAS_LEAK" | "CLEAR_FAULTS") {
    if (!canControl) {
      toast("Vai trò hiện tại không có quyền mô phỏng hoặc khôi phục sự cố.", "warning");
      return;
    }
    setFaultBusy(true);
    try {
      const res = await fetch("/api/control/fault-inject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ faultType, confirmRiskAck: true }),
      });
      const json = (await res.json()) as {
        error?: string;
        snapshot?: PlantSnapshot;
        interlockLatencyMs?: number;
      };
      if (!res.ok) {
        toast(json.error || "Không thể thực hiện thao tác sự cố.", "warning");
        return;
      }
      if (json.snapshot) {
        pushSnapshot(json.snapshot);
      }
      setConfirmFaultOpen(false);
      if (faultType === "TOXIC_GAS_LEAK") {
        toast(
          `Đã mô phỏng sự cố khí độc vượt ngưỡng QCVN (Interlock ${json.interlockLatencyMs ?? 0}ms, bật FAN-01 100%)!`,
          "warning"
        );
      } else {
        toast("Đã khôi phục hệ thống môi trường về trạng thái bình thường!", "success");
      }
      void fetchHistory();
    } finally {
      setFaultBusy(false);
    }
  }

  const fetchHistory = React.useCallback(
    async (nextRange = range, nextDevice = deviceCode, fromVal = customFrom, toVal = customTo) => {
      setLoading(true);
      setErrorMsg(null);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const params = new URLSearchParams({ range: nextRange, deviceCode: nextDevice });
        if (nextRange === "custom" && fromVal) {
          params.set("from", new Date(fromVal).toISOString());
          if (toVal) params.set("to", new Date(toVal).toISOString());
        }
        const res = await fetch(`/api/environment/history?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const json = (await res.json()) as EnvironmentHistoryPayload & { error?: string };
        if (!res.ok) {
          setErrorMsg(json.error || "Không thể tải dữ liệu lịch sử môi trường.");
          return;
        }
        setHistory(json);
      } catch (err) {
        const isTimeout = err instanceof Error && err.name === "AbortError";
        setErrorMsg(
          isTimeout
            ? "Hết thời gian chờ (8s) khi tải lịch sử quan trắc. Vui lòng bấm Thử lại."
            : "Lỗi kết nối máy chủ khi tải lịch sử quan trắc."
        );
      } finally {
        clearTimeout(timer);
        setLoading(false);
      }
    },
    [range, deviceCode, customFrom, customTo]
  );

  const exportUrl = React.useMemo(() => {
    const params = new URLSearchParams({ range, deviceCode });
    if (range === "custom" && customFrom) {
      params.set("from", new Date(customFrom).toISOString());
      if (customTo) params.set("to", new Date(customTo).toISOString());
    }
    return `/api/environment/export?${params.toString()}`;
  }, [range, deviceCode, customFrom, customTo]);

  const pmDev = snapshot.devices.find((d) => d.deviceCode === "ENV-PM25");
  const gasDev = snapshot.devices.find((d) => d.deviceCode === "ENV-GAS");
  const coldDev = snapshot.devices.find((d) => d.deviceCode === "ENV-COLD");
  const wwDev = snapshot.devices.find((d) => d.deviceCode === "ENV-WW");

  const pm25 = pmDev?.metrics.pm25UgM3 ?? 24.8;
  const coPpm = gasDev?.metrics.coPpm ?? 8.2;
  const nh3Ppm = gasDev?.metrics.nh3Ppm ?? 4.1;
  const coldTemp = coldDev?.metrics.temperatureC ?? -18.6;
  const humidity = coldDev?.metrics.humidityPct ?? 61.5;
  const phLevel = wwDev?.metrics.phLevel ?? 7.12;
  const wwFlow = wwDev?.metrics.wastewaterFlowLpm ?? 54;

  const cards = [
    {
      code: "ENV-PM25",
      title: "Bụi mịn PM2.5 Nhà xưởng",
      value: `${pm25.toFixed(1)} µg/m³`,
      pct: Math.min(100, Math.round((pm25 / (QCVN_THRESHOLDS.pm25Max * 1.3)) * 100)),
      limitText: `An toàn < 35 • Cảnh báo 35–50 • Nguy hiểm > ${QCVN_THRESHOLDS.pm25Max} µg/m³`,
      level: classifyMaxThreshold(pm25, 35, QCVN_THRESHOLDS.pm25Max),
      device: pmDev,
      icon: CloudFog,
    },
    {
      code: "ENV-GAS",
      title: "Khí độc CO / NH₃",
      value: `${coPpm.toFixed(1)} / ${nh3Ppm.toFixed(1)} ppm`,
      pct: Math.min(100, Math.round((Math.max(coPpm / QCVN_THRESHOLDS.coMax, nh3Ppm / QCVN_THRESHOLDS.nh3Max)) * 75)),
      limitText: `CO ≤ ${QCVN_THRESHOLDS.coMax} ppm • NH₃ ≤ ${QCVN_THRESHOLDS.nh3Max} ppm`,
      level:
        coPpm > QCVN_THRESHOLDS.coMax || nh3Ppm > QCVN_THRESHOLDS.nh3Max
          ? ("DANGER" as const)
          : coPpm >= 20 || nh3Ppm >= 15
          ? ("WARNING" as const)
          : ("SAFE" as const),
      device: gasDev,
      icon: Wind,
    },
    {
      code: "ENV-COLD",
      title: "Kho lạnh & Độ ẩm",
      value: `${coldTemp.toFixed(1)}°C • ${humidity.toFixed(0)}%`,
      pct: Math.min(100, Math.max(10, Math.round(((coldTemp + 24) / 14) * 100))),
      limitText: `Chuẩn bảo quản -22°C đến -15.5°C • Ẩm 40–75%`,
      level: classifyColdTemp(coldTemp),
      device: coldDev,
      icon: ThermometerSnowflake,
    },
    {
      code: "ENV-WW",
      title: "Nước thải pH & Lưu lượng",
      value: `pH ${phLevel.toFixed(2)} • ${wwFlow.toFixed(0)} L/p`,
      pct: Math.min(100, Math.round((phLevel / 14) * 100)),
      limitText: `QCVN 40 Cột A: pH ${QCVN_THRESHOLDS.phMin} – ${QCVN_THRESHOLDS.phMax}`,
      level: classifyPh(phLevel),
      device: wwDev,
      icon: Droplets,
    },
  ];

  const hasDanger = cards.some((c) => c.level === "DANGER");

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <Badge variant={hasDanger ? "destructive" : "success"}>
              {hasDanger ? (
                <>
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Cảnh báo Vượt ngưỡng Môi trường
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Đạt chuẩn QCVN 05 &amp; QCVN 40
                </>
              )}
            </Badge>
            <Badge variant={streamStatus === "LIVE" ? "success" : "warning"}>
              {streamStatus === "LIVE" ? (
                <Wifi className="h-3 w-3" />
              ) : (
                <WifiOff className="h-3 w-3" />
              )}
              {streamStatus === "LIVE" ? "Cập nhật 1s Realtime" : "Đang đồng bộ lại"}
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">
            Giám sát Môi trường &amp; Quan trắc Tuân thủ QCVN
          </h1>
          <p className="text-sm text-muted-foreground">
            Theo dõi trực tuyến bụi mịn PM2.5, khí độc CO/NH₃, nhiệt độ – độ ẩm kho lạnh và nước thải pH theo 3 mức ngưỡng an toàn.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {canControl && (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={faultBusy}
                onClick={() => setConfirmFaultOpen(true)}
                className="border-rose-500/50 text-rose-500 hover:bg-rose-500/10"
              >
                <AlertTriangle className="h-4 w-4" />
                Mô phỏng sự cố
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={faultBusy}
                onClick={() => void runEnvFaultAction("CLEAR_FAULTS")}
                className="border-emerald-500/50 text-emerald-500 hover:bg-emerald-500/10"
              >
                <CheckCircle2 className="h-4 w-4" />
                Khôi phục bình thường
              </Button>
            </>
          )}
          <Button
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void fetchHistory()}
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Làm mới
          </Button>
          <a
            href={exportUrl}
            onClick={() => toast("Đang tải file CSV lịch sử quan trắc môi trường...", "info")}
          >
            <Button size="sm">
              <Download className="h-4 w-4" />
              Xuất CSV Môi trường
            </Button>
          </a>
        </div>
      </div>

      {/* Data Source & Simulator Toggle + AIoT Flow */}
      <DataSourceBanner snapshot={snapshot} canControl={canControl} />

      {/* Color-coded Realtime Sensor Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((c) => {
          const style = getLevelBadge(c.level);
          const Icon = c.icon;
          const online = c.device?.isOnline ?? true;
          return (
            <Card key={c.code} className={`${style.cardClass} transition-colors`}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon className={`h-4 w-4 ${style.textClass}`} />
                    <span className="font-mono text-xs font-bold text-muted-foreground">
                      {c.code}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {c.device?.isHardwareLive && (
                      <Badge variant="default" className="text-[9px]">ESP32</Badge>
                    )}
                    <Badge variant={online ? style.variant : "secondary"} className="text-[10px]">
                      {online ? style.label : "OFFLINE"}
                    </Badge>
                  </div>
                </div>
                <CardTitle className="text-sm pt-1">{c.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                <p className={`text-2xl font-extrabold font-mono tabular-nums ${style.textClass}`}>
                  {c.value}
                </p>
                <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${style.barClass}`}
                    style={{ width: `${c.pct}%` }}
                  />
                </div>
                <p className="text-[11px] text-muted-foreground leading-snug">{c.limitText}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Time-Range & Station Filter Bar */}
      <Card>
        <CardContent className="pt-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Calendar className="h-4 w-4 text-primary mr-1" />
              {RANGE_PRESETS.map((p) => (
                <Button
                  key={p.key}
                  size="sm"
                  variant={range === p.key ? "default" : "outline"}
                  onClick={() => {
                    setRange(p.key);
                    if (p.key !== "custom") {
                      void fetchHistory(p.key, deviceCode);
                    }
                  }}
                >
                  {p.label}
                </Button>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Select
                aria-label="Lọc theo trạm cảm biến môi trường"
                value={deviceCode}
                onChange={(e) => {
                  const val = e.target.value;
                  setDeviceCode(val);
                  void fetchHistory(range, val);
                }}
                className="w-full sm:w-56"
              >
                <option value="ALL">Tất cả 4 Trạm Quan trắc</option>
                <option value="ENV-PM25">ENV-PM25 — Bụi mịn PM2.5</option>
                <option value="ENV-GAS">ENV-GAS — Khí độc CO / NH₃</option>
                <option value="ENV-COLD">ENV-COLD — Kho lạnh &amp; Độ ẩm</option>
                <option value="ENV-WW">ENV-WW — Nước thải pH</option>
              </Select>
            </div>
          </div>

          {range === "custom" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t items-end">
              <div>
                <label className="text-xs font-bold uppercase text-muted-foreground">Từ thời điểm</label>
                <Input
                  type="datetime-local"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold uppercase text-muted-foreground">Đến thời điểm</label>
                <Input
                  type="datetime-local"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="mt-1"
                />
              </div>
              <Button
                disabled={!customFrom || loading}
                onClick={() => void fetchHistory("custom", deviceCode, customFrom, customTo)}
              >
                Áp dụng bộ lọc thời gian
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Error / Loading / Empty / Data states */}
      {errorMsg && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-rose-500 font-semibold">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <Button size="sm" variant="outline" onClick={() => void fetchHistory()}>
            Thử lại
          </Button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-80 rounded-2xl border bg-muted/30 animate-pulse" />
          <div className="h-80 rounded-2xl border bg-muted/30 animate-pulse" />
        </div>
      ) : history.chartSeries.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <Database className="h-10 w-10 text-muted-foreground mx-auto" />
            <p className="font-bold text-base">Không có dữ liệu quan trắc trong khoảng thời gian đã chọn</p>
            <p className="text-xs text-muted-foreground">
              Hãy mở rộng khoảng thời gian lọc (ví dụ 24 giờ hoặc 7 ngày) hoặc chọn tất cả các trạm cảm biến.
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setRange("24h");
                setDeviceCode("ALL");
                void fetchHistory("24h", "ALL");
              }}
            >
              Khôi phục bộ lọc 24h
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <EnvironmentCharts chartSeries={history.chartSeries} />

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Lịch sử Dữ liệu Quan trắc Môi trường ({history.records.length} / {history.totalMatched} bản ghi)
              </CardTitle>
              <CardDescription>
                Hiển thị bản ghi mới nhất theo bộ lọc thời gian &amp; trạm cảm biến
              </CardDescription>
            </CardHeader>
            <CardContent>
              {/* Mobile cards */}
              <div className="space-y-2.5 md:hidden">
                {history.records.slice(0, 30).map((r) => (
                  <div key={r.id} className="rounded-xl border p-3 text-xs space-y-1.5 bg-muted/20">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="font-mono">{r.deviceCode}</Badge>
                      <span suppressHydrationWarning className="font-mono text-muted-foreground">
                        {new Date(r.recordedAt).toLocaleString("vi-VN")}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1 font-mono pt-1">
                      {r.pm25UgM3 !== null && <span>PM2.5: <strong>{r.pm25UgM3} µg/m³</strong></span>}
                      {r.coPpm !== null && <span>CO: <strong>{r.coPpm} ppm</strong></span>}
                      {r.nh3Ppm !== null && <span>NH₃: <strong>{r.nh3Ppm} ppm</strong></span>}
                      {r.temperatureC !== null && <span>Nhiệt độ: <strong>{r.temperatureC}°C</strong></span>}
                      {r.humidityPct !== null && <span>Độ ẩm: <strong>{r.humidityPct}%</strong></span>}
                      {r.phLevel !== null && <span>pH: <strong>{r.phLevel}</strong></span>}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop/Tablet table */}
              <div className="hidden md:block overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b uppercase text-muted-foreground">
                      <th className="py-2.5 px-3">Thời gian</th>
                      <th className="py-2.5 px-3">Trạm</th>
                      <th className="py-2.5 px-3">PM2.5</th>
                      <th className="py-2.5 px-3">CO</th>
                      <th className="py-2.5 px-3">NH₃</th>
                      <th className="py-2.5 px-3">Nhiệt độ</th>
                      <th className="py-2.5 px-3">Độ ẩm</th>
                      <th className="py-2.5 px-3">pH</th>
                      <th className="py-2.5 px-3">Nguồn</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y font-mono">
                    {history.records.map((r) => (
                      <tr key={r.id} className="hover:bg-muted/40">
                        <td suppressHydrationWarning className="py-2 px-3 whitespace-nowrap">
                          {new Date(r.recordedAt).toLocaleString("vi-VN")}
                        </td>
                        <td className="py-2 px-3 font-bold text-primary">{r.deviceCode}</td>
                        <td className="py-2 px-3">{r.pm25UgM3 ?? "—"}</td>
                        <td className="py-2 px-3">{r.coPpm ?? "—"}</td>
                        <td className="py-2 px-3">{r.nh3Ppm ?? "—"}</td>
                        <td className="py-2 px-3">{r.temperatureC ?? "—"}</td>
                        <td className="py-2 px-3">{r.humidityPct ?? "—"}</td>
                        <td className="py-2 px-3">{r.phLevel ?? "—"}</td>
                        <td className="py-2 px-3">
                          <Badge variant={r.source === "ESP32_HARDWARE" ? "success" : "secondary"} className="text-[10px]">
                            {r.source}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
      {/* AI Anomaly Detection & Short-term Forecast (Core Flow) */}
      <AiAnomalyForecastCard snapshot={snapshot} id="ai-anomaly" />

      <ConfirmActionModal
        open={confirmFaultOpen}
        spec={{
          title: "Mô phỏng Sự cố Vượt ngưỡng Khí độc Môi trường",
          deviceLabel: "ENV-GAS & FAN-01 (Phân khu B / A)",
          actionLabel: "Kích hoạt kịch bản rò rỉ CO > 50 ppm & NH₃ > 30 ppm",
          consequence:
            "Chỉ số môi trường sẽ chuyển màu Đỏ (Nguy hiểm), phát cảnh báo ISA-18.2 và tự động bật Quạt hút FAN-01 100% qua cơ chế liên động <500ms.",
          severity: "CRITICAL",
          confirmButtonText: "Chạy Mô phỏng sự cố",
        }}
        busy={faultBusy}
        onCancel={() => setConfirmFaultOpen(false)}
        onConfirm={() => runEnvFaultAction("TOXIC_GAS_LEAK")}
      />
    </div>
  );
}
