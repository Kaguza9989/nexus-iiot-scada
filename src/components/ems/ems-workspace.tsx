"use client";

import * as React from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { Zap, Leaf, AlertTriangle, CheckCircle2, Coins, RefreshCw } from "lucide-react";
import { formatVnd } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/providers";

interface EmsOverviewData {
  live: {
    zoneAKw: number;
    zoneBKw: number;
    coldRoomKw: number;
    totalKw: number;
    cumulativeKwh: number;
    powerFactor: number;
    tariffType: "NORMAL" | "PEAK";
    estimatedCostVnd: number;
    co2EmissionsKg: number;
    lowPowerFactorWarning: boolean;
  };
  series: Array<{
    time: string;
    zoneAKw: number;
    coldRoomKw: number;
    zoneBKw: number;
    totalKw: number;
    powerFactor: number;
  }>;
  zoneDistribution: Array<{ name: string; kw: number }>;
}

const EmsCharts = React.memo(function EmsCharts({
  zoneDistribution,
  series,
}: {
  zoneDistribution: EmsOverviewData["zoneDistribution"];
  series: EmsOverviewData["series"];
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="text-base">So sánh Công suất tiêu thụ theo Phân khu (kW)</CardTitle>
          <CardDescription>
            Phân khu A (Động cơ/Bơm), Kho lạnh -18.6°C và Phân khu B
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={zoneDistribution} margin={{ top: 10, right: 16, left: -10, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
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
                <Bar
                  dataKey="kw"
                  name="Công suất (kW)"
                  fill="#06b6d4"
                  radius={[6, 6, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle className="text-base">Xu hướng Công suất Tổng (kW) &amp; Hệ số Cos φ</CardTitle>
          <CardDescription>Dữ liệu chuỗi thời gian lưu thực tế trong Database</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={series}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" domain={[0.75, 1]} tick={{ fontSize: 11 }} />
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
                  dataKey="totalKw"
                  name="Tổng tải (kW)"
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="powerFactor"
                  name="Cos φ"
                  stroke="#10b981"
                  strokeWidth={2.5}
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

export function EmsWorkspaceClient({
  initialData,
  canControl,
}: {
  initialData: EmsOverviewData;
  canControl: boolean;
}) {
  const { toast } = useToast();
  const [data, setData] = React.useState(initialData);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    setData(initialData);
  }, [initialData]);

  const reload = React.useCallback(async () => {
    const res = await fetch("/api/ems/overview");
    if (res.ok) {
      setData((await res.json()) as EmsOverviewData);
    }
  }, []);

  React.useEffect(() => {
    const id = setInterval(() => void reload(), 3000);
    return () => clearInterval(id);
  }, [reload]);

  async function switchTariff(tariffType: "NORMAL" | "PEAK") {
    if (!canControl) {
      toast("Vai trò hiện tại không có quyền chuyển biểu giá EVN.", "warning");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/ems/tariff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tariffType }),
      });
      if (res.ok) {
        toast(
          `Đã chuyển biểu giá điện công nghiệp EVN sang ${
            tariffType === "PEAK" ? "Giờ Cao điểm (3.398 đ/kWh)" : "Giờ Bình thường (1.833 đ/kWh)"
          }`,
          "success"
        );
        await reload();
      }
    } finally {
      setBusy(false);
    }
  }

  const { live, series, zoneDistribution } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <Badge variant="default" className="mb-1">
            Energy &amp; Carbon EMS • Biểu giá EVN &amp; Tín chỉ Carbon
          </Badge>
          <h1 className="text-2xl sm:text-3xl font-extrabold">
            Quản lý Năng lượng &amp; Phát thải Carbon (VSIP-02)
          </h1>
          <p className="text-sm text-muted-foreground">
            Tính toán thời gian thực công suất (kW), điện năng ca (kWh), hệ số Cos φ, chi phí EVN &amp; phát thải CO₂ quy đổi.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            size="sm"
            variant={live.tariffType === "NORMAL" ? "default" : "outline"}
            disabled={!canControl || busy}
            onClick={() => void switchTariff("NORMAL")}
          >
            Giờ Bình thường (1.833đ/kWh)
          </Button>
          <Button
            size="sm"
            variant={live.tariffType === "PEAK" ? "destructive" : "outline"}
            disabled={!canControl || busy}
            onClick={() => void switchTariff("PEAK")}
          >
            Giờ Cao điểm (3.398đ/kWh)
          </Button>
          <Button size="sm" variant="outline" onClick={() => void reload()}>
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Low Power Factor Warning */}
      {live.lowPowerFactorWarning && (
        <div className="rounded-2xl border-2 border-amber-500/60 bg-amber-500/10 p-4 flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 animate-bounce" />
          <div className="text-xs sm:text-sm">
            <p className="font-extrabold text-amber-500">
              CẢNH BÁO HỆ SỐ CÔNG SUẤT COS φ THẤP ({live.powerFactor} &lt; 0.90)
            </p>
            <p className="text-muted-foreground">
              Nguy cơ bị phạt tiền công suất phản kháng theo quy định EVN. Kiểm tra tủ tụ bù hạ thế hoặc giảm chạy non tải ở Phân khu A.
            </p>
          </div>
        </div>
      )}

      {/* 5 EMS KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <Zap className="h-3.5 w-3.5 text-amber-400" /> Tổng Công suất tức thời
            </p>
            <p className="text-2xl font-extrabold mt-1 tabular-nums text-primary">{live.totalKw} kW</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Điện năng Lũy kế Ca</p>
            <p className="text-2xl font-extrabold mt-1 tabular-nums">{live.cumulativeKwh.toFixed(2)} kWh</p>
          </CardContent>
        </Card>
        <Card className={live.lowPowerFactorWarning ? "border-amber-500/50" : ""}>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Hệ số Công suất (Cos φ)</p>
            <p className={`text-2xl font-extrabold mt-1 tabular-nums ${live.lowPowerFactorWarning ? "text-amber-500" : "text-emerald-500"}`}>
              {live.powerFactor}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1">
              {live.lowPowerFactorWarning ? (
                <span className="text-amber-500 font-semibold">Dưới ngưỡng 0.90</span>
              ) : (
                <>
                  <CheckCircle2 className="h-3 w-3 text-emerald-500" /> Đạt chuẩn EVN (≥ 0.90)
                </>
              )}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <Coins className="h-3.5 w-3.5 text-cyan-400" /> Chi phí Điện Ca (EVN)
            </p>
            <p className="text-2xl font-extrabold mt-1 tabular-nums text-cyan-400">
              {formatVnd(live.estimatedCostVnd)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <Leaf className="h-3.5 w-3.5 text-emerald-500" /> Phát thải Carbon (CO₂)
            </p>
            <p className="text-2xl font-extrabold mt-1 tabular-nums text-emerald-500">
              {live.co2EmissionsKg} kg
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <EmsCharts zoneDistribution={zoneDistribution} series={series} />
    </div>
  );
}
