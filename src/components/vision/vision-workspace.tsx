"use client";

import * as React from "react";
import {
  CheckCircle2,
  Upload,
  Loader2,
  Cpu,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { useToast } from "@/components/providers";
import { LiveVisionCameras } from "@/components/vision/live-vision-cameras";
import { useTelemetryStream } from "@/components/scada/telemetry-stream-context";
import { AiAnomalyForecastCard } from "@/components/ai/ai-anomaly-forecast-card";

interface VisionEventRow {
  id: string;
  cameraCode: string;
  cameraName: string;
  eventType: string;
  label: string;
  confidence: number;
  actionTaken: string;
  severity: string;
  createdAt: string | Date;
}

export function VisionWorkspaceClient({
  initialEvents,
}: {
  initialEvents: VisionEventRow[];
}) {
  const { toast } = useToast();
  const { snapshot: streamSnapshot } = useTelemetryStream();
  const [events, setEvents] = React.useState(initialEvents);

  React.useEffect(() => {
    setEvents(initialEvents);
  }, [initialEvents]);

  // CAM-01 & CAM-02 Counters/Modes (120ms animation tick isolated inside LiveVisionCameras)
  const [ppeViolation, setPpeViolation] = React.useState(false);
  const [passCount, setPassCount] = React.useState(1248);
  const [rejectCount, setRejectCount] = React.useState(14);
  const [forceDefect, setForceDefect] = React.useState(false);

  // Image Upload Scanner State
  const [scanCam, setScanCam] = React.useState<"CAM-01" | "CAM-02">("CAM-01");
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [scanFileName, setScanFileName] = React.useState("");
  const [scanMime, setScanMime] = React.useState<"image/png" | "image/jpeg" | "image/webp">("image/jpeg");
  const [scanning, setScanning] = React.useState(false);
  const [scanResult, setScanResult] = React.useState<{
    eventType: string;
    label: string;
    confidence: number;
    actionTaken: string;
    engine: string;
  } | null>(null);

  const logVisionTrigger = React.useCallback(async (
    cameraCode: "CAM-01" | "CAM-02",
    eventType: "PPE_VIOLATION" | "PPE_COMPLIANT" | "QC_REJECT" | "QC_PASS",
    label: string,
    confidence: number,
    actionTaken: string,
    severity: "INFO" | "WARN"
  ) => {
    const cameraName =
      cameraCode === "CAM-01"
        ? "CAM-01 (An toàn Lao động PPE & LOTO)"
        : "CAM-02 (Kiểm định Đóng gói AI QC)";

    const res = await fetch("/api/vision/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cameraCode,
        cameraName,
        eventType,
        label,
        confidence,
        actionTaken,
        severity,
      }),
    });
    if (res.ok) {
      const json = (await res.json()) as { event?: VisionEventRow };
      if (json.event) {
        setEvents((prev) => [json.event!, ...prev]);
      }
    }
  }, []);

  const togglePpeDemo = React.useCallback(async () => {
    const next = !ppeViolation;
    setPpeViolation(next);
    if (next) {
      await logVisionTrigger(
        "CAM-01",
        "PPE_VIOLATION",
        "Phát hiện nhân sự không đội mũ bảo hộ trong vùng Bồn áp suất / LOTO",
        97.4,
        "Phát còi cảnh báo vùng LOTO & lưu sự kiện SOE",
        "WARN"
      );
      toast("CAM-01: Phát hiện vi phạm PPE (Không mũ bảo hộ • 97.4%)!", "warning");
    } else {
      await logVisionTrigger(
        "CAM-01",
        "PPE_COMPLIANT",
        "Công nhân trang bị đầy đủ Mũ bảo hộ & Áo phản quang",
        98.6,
        "Đạt chuẩn PPE — Tiếp tục giám sát",
        "INFO"
      );
      toast("CAM-01: Trạng thái PPE đạt chuẩn an toàn!", "success");
    }
  }, [logVisionTrigger, ppeViolation, toast]);

  const qcTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(() => {
    return () => {
      if (qcTimerRef.current) clearTimeout(qcTimerRef.current);
    };
  }, []);

  const triggerQcRejectDemo = React.useCallback(async () => {
    setForceDefect(true);
    setRejectCount((c) => c + 1);
    await logVisionTrigger(
      "CAM-02",
      "QC_REJECT",
      "Phát hiện chai đóng nắp lệch / móp thân tại Line 01",
      96.9,
      "Kích hoạt tay gạt khí nén loại bỏ chai lỗi tự động",
      "WARN"
    );
    toast("CAM-02: Đã phát hiện chai lỗi nắp & kích hoạt tay gạt khí nén!", "warning");
    if (qcTimerRef.current) clearTimeout(qcTimerRef.current);
    qcTimerRef.current = setTimeout(() => {
      setForceDefect(false);
      setPassCount((c) => c + 4);
    }, 2400);
  }, [logVisionTrigger, toast]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanFileName(file.name);
    if (file.type === "image/png" || file.type === "image/webp" || file.type === "image/jpeg") {
      setScanMime(file.type);
    } else {
      setScanMime("image/jpeg");
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPreviewUrl(String(reader.result));
      setScanResult(null);
    };
    reader.readAsDataURL(file);
  }

  async function handleInspectUpload() {
    if (!previewUrl) return;
    setScanning(true);
    try {
      const apiKey = window.localStorage.getItem("nexus_gemini_api_key") || undefined;
      const res = await fetch("/api/vision/inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cameraCode: scanCam,
          imageBase64: previewUrl,
          mimeType: scanMime,
          fileName: scanFileName,
          apiKey,
        }),
      });
      const json = (await res.json()) as {
        event?: VisionEventRow;
        analysis?: {
          eventType: string;
          label: string;
          confidence: number;
          actionTaken: string;
          engine: string;
        };
        error?: string;
      };
      if (!res.ok || !json.analysis) {
        toast(json.error || "Không thể phân tích ảnh.", "warning");
        return;
      }
      setScanResult(json.analysis);
      if (json.event) {
        setEvents((prev) => [json.event!, ...prev]);
      }
      toast(`Quét AI Vision hoàn tất (${json.analysis.confidence}%)!`, "success");
    } finally {
      setScanning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <Badge variant="default">Giám sát Thị giác AI &amp; Camera Biên</Badge>
            <Badge variant="outline">Phân tích Hình ảnh Thời gian thực</Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">
            Giám sát Thị giác AI (An toàn PPE &amp; Kiểm định QC)
          </h1>
          <p className="text-sm text-muted-foreground">
            Nhận diện an toàn lao động khu vực bồn áp suất/LOTO và tự động phân loại chai lỗi trên băng chuyền VSIP-02.
          </p>
        </div>
      </div>

      {/* Dual Live Edge Camera Feeds (Isolated 120ms animation loop) */}
      <LiveVisionCameras
        ppeViolation={ppeViolation}
        passCount={passCount}
        rejectCount={rejectCount}
        forceDefect={forceDefect}
        onTogglePpe={() => void togglePpeDemo()}
        onTriggerQcReject={() => void triggerQcRejectDemo()}
      />

      {/* Real Image Upload & AI Scanner + Vision Event History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Upload className="h-4 w-4 text-primary" />
              Quét Ảnh Thực tế từ Máy tính (AI Vision Inspector)
            </CardTitle>
            <CardDescription>
              Tải ảnh hiện trường hoặc sản phẩm để phân tích bằng Gemini Vision Multimodal / Local Edge Vision
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold uppercase text-muted-foreground">Chế độ Camera</label>
                <Select
                  value={scanCam}
                  onChange={(e) => setScanCam(e.target.value as "CAM-01" | "CAM-02")}
                  className="mt-1"
                >
                  <option value="CAM-01">CAM-01 (Kiểm tra PPE)</option>
                  <option value="CAM-02">CAM-02 (Kiểm tra Đóng gói)</option>
                </Select>
              </div>
              <div>
                <label className="text-xs font-bold uppercase text-muted-foreground">Chọn tệp ảnh</label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="mt-1 block w-full text-xs text-muted-foreground file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-primary/15 file:text-primary file:font-bold cursor-pointer"
                />
              </div>
            </div>

            {previewUrl && (
              <div className="relative rounded-xl overflow-hidden border border-slate-700 bg-slate-950">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={previewUrl} alt="Vision preview" className="w-full max-h-56 object-contain" />
                {scanResult && (
                  <div
                    className={`absolute top-3 left-3 px-2.5 py-1 rounded-lg text-xs font-extrabold shadow-lg ${
                      scanResult.eventType.includes("VIOLATION") || scanResult.eventType.includes("REJECT")
                        ? "bg-rose-600 text-white"
                        : "bg-emerald-500 text-slate-950"
                    }`}
                  >
                    {scanResult.eventType} • {scanResult.confidence}%
                  </div>
                )}
              </div>
            )}

            <Button
              disabled={!previewUrl || scanning}
              onClick={() => void handleInspectUpload()}
              className="w-full font-bold"
            >
              {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cpu className="h-4 w-4" />}
              Chạy Nhận diện AI Vision
            </Button>

            {scanResult && (
              <div className="rounded-xl border p-3 text-xs space-y-1 bg-muted/20">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-primary">{scanResult.engine}</span>
                  <Badge variant="outline">{scanResult.confidence}%</Badge>
                </div>
                <p className="font-semibold">{scanResult.label}</p>
                <p className="text-muted-foreground">Hành động: {scanResult.actionTaken}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              Nhật ký Sự kiện AI Computer Vision ({events.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b uppercase text-muted-foreground">
                    <th className="py-2.5 px-3">Thời gian</th>
                    <th className="py-2.5 px-3">Camera</th>
                    <th className="py-2.5 px-3">Nhận diện &amp; Độ tin cậy</th>
                    <th className="py-2.5 px-3">Hành động Tự động</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {events.map((ev) => (
                    <tr key={ev.id} className="hover:bg-muted/40">
                      <td suppressHydrationWarning className="py-2.5 px-3 font-mono whitespace-nowrap">
                        {new Date(ev.createdAt).toLocaleString("vi-VN")}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-primary">
                        {ev.cameraCode}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge
                            variant={ev.severity === "WARN" || ev.severity === "CRITICAL" ? "warning" : "success"}
                            className="text-[10px]"
                          >
                            {ev.eventType} • {ev.confidence}%
                          </Badge>
                        </div>
                        <p className="mt-1 font-medium">{ev.label}</p>
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground">{ev.actionTaken}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* AI Anomaly Detection & Forecast on Core AI Flow */}
      {streamSnapshot && <AiAnomalyForecastCard snapshot={streamSnapshot} id="ai-forecast" />}
    </div>
  );
}
