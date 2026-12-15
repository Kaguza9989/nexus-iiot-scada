"use client";

import * as React from "react";
import Link from "next/link";
import { Cpu, Play, Pause, Radio, ArrowRight, Loader2 } from "lucide-react";
import type { PlantSnapshot } from "@/server/engine/plant-engine";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/providers";
import { useTelemetryStream } from "@/components/scada/telemetry-stream-context";

export function DataSourceBanner({
  snapshot,
  canControl,
}: {
  snapshot: PlantSnapshot;
  canControl: boolean;
}) {
  const { toast } = useToast();
  const { pushSnapshot } = useTelemetryStream();
  const [busy, setBusy] = React.useState(false);

  const anyHardwareLive = snapshot.devices.some((d) => d.isHardwareLive);
  const simOn = snapshot.simulatorEnabled;

  async function toggleSimulator() {
    if (!canControl) {
      toast("Chỉ Giám đốc hoặc Kỹ sư SCADA được bật/tắt Simulator.", "warning");
      return;
    }
    setBusy(true);
    try {
      const nextEnabled = !simOn;
      const res = await fetch("/api/control/simulator", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const json = (await res.json()) as { snapshot?: PlantSnapshot; error?: string };
      if (!res.ok || !json.snapshot) {
        toast(json.error || "Không thể chuyển chế độ Simulator.", "warning");
        return;
      }
      pushSnapshot(json.snapshot);
      toast(
        nextEnabled
          ? "Đã BẬT chế độ Simulator mô phỏng dữ liệu 1s."
          : "Đã TẠM DỪNG Simulator (chỉ cập nhật từ phần cứng thật nếu có).",
        "info"
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border bg-card/85 p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 flex-wrap text-xs">
        {anyHardwareLive && (
          <Badge variant="success" className="gap-1">
            <Cpu className="h-3.5 w-3.5" />
            Phần cứng thật ESP32 LIVE
          </Badge>
        )}
        {simOn ? (
          <Badge variant="warning" className="gap-1">
            <Radio className="h-3.5 w-3.5 animate-pulse" />
            Dữ liệu mô phỏng (Simulator 1Hz)
          </Badge>
        ) : (
          <Badge variant="secondary" className="gap-1">
            Simulator đang tạm dừng
          </Badge>
        )}
        <span className="text-muted-foreground hidden sm:inline">
          Luồng AIoT: Cảm biến → Thu thập ({simOn ? "Simulator" : "Edge"}) → Xử lý Engine → SSE Realtime → Cảnh báo 3 mức → Điều khiển
        </span>
      </div>

      <div className="flex items-center gap-2 flex-wrap shrink-0">
        {canControl && (
          <Button
            size="sm"
            variant={simOn ? "outline" : "default"}
            disabled={busy}
            onClick={() => void toggleSimulator()}
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : simOn ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            {simOn ? "Tắt Simulator" : "Bật Simulator"}
          </Button>
        )}
        <Link href="/hardware">
          <Button size="sm" variant="ghost" className="text-xs text-primary">
            Hướng dẫn kết nối phần cứng
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>
    </div>
  );
}
