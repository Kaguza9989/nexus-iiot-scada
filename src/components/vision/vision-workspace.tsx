"use client";

import * as React from "react";
import {
  Camera,
  ShieldAlert,
  CheckCircle2,
  Upload,
  Loader2,
  ScanEye,
  AlertTriangle,
  Cpu,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { useToast } from "@/components/providers";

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
  const [events, setEvents] = React.useState(initialEvents);

  React.useEffect(() => {
    setEvents(initialEvents);
  }, [initialEvents]);

  // CAM-01 Live PPE State
  const [ppeViolation, setPpeViolation] = React.useState(false);
  const [workerX, setWorkerX] = React.useState(130);

  // CAM-02 Live Packaging QC State
  const [bottleStep, setBottleStep] = React.useState(0);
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

  // Smooth 60FPS-friendly 120ms SVG simulation ticks
  React.useEffect(() => {
    const id = setInterval(() => {
      setWorkerX((x) => {
        const next = x + 3;
        return next > 340 ? 60 : next;
      });
      setBottleStep((s) => (s + 1) % 60);
    }, 120);
    return () => clearInterval(id);
  }, []);

  const isDefectFrame = forceDefect || (bottleStep >= 24 && bottleStep <= 36 && rejectCount % 2 === 0);

  async function logVisionTrigger(
    cameraCode: "CAM-01" | "CAM-02",
    eventType: "PPE_VIOLATION" | "PPE_COMPLIANT" | "QC_REJECT" | "QC_PASS",
    label: string,
    confidence: number,
    actionTaken: string,
    severity: "INFO" | "WARN"
  ) {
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
  }

  async function togglePpeDemo() {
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
  }

  async function triggerQcRejectDemo() {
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
    setTimeout(() => {
      setForceDefect(false);
      setPassCount((c) => c + 4);
    }, 2400);
  }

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

  const yieldPct = ((passCount / Math.max(1, passCount + rejectCount)) * 100).toFixed(2);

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

      {/* Dual Live Edge Camera Feeds */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CAM-01 PPE Detection */}
        <Card className={ppeViolation ? "border-rose-500/60 glow-rose" : "border-emerald-500/35"}>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Camera className="h-4 w-4 text-cyan-400" />
                CAM-01: An toàn Lao động PPE &amp; LOTO
              </CardTitle>
              <CardDescription>Khu vực Bồn Áp suất Thanh trùng • 30 FPS Edge Inference</CardDescription>
            </div>
            <Button
              size="sm"
              variant={ppeViolation ? "outline" : "destructive"}
              onClick={() => void togglePpeDemo()}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              {ppeViolation ? "Khôi phục PPE" : "Mô phỏng Vi phạm PPE"}
            </Button>
          </CardHeader>
          <CardContent>
            <svg viewBox="0 0 460 220" className="w-full h-auto rounded-xl bg-slate-950 border border-slate-800">
              {/* Camera HUD */}
              <rect width="460" height="220" fill="#070d1a" />
              {/* Danger Zone Hatch */}
              <rect x="275" y="36" width="165" height="164" rx="8" fill="#450a0a" fillOpacity="0.35" stroke="#ef4444" strokeDasharray="5 4" />
              <text x="357" y="54" textAnchor="middle" fill="#fca5a5" fontSize="9" fontWeight="800">
                VÙNG CẤM LOTO / ÁP SUẤT CAO
              </text>

              {/* Moving Worker Silhouette */}
              <g transform={`translate(${workerX}, 78)`}>
                {/* Helmet */}
                {!ppeViolation && (
                  <path d="M 14 6 Q 25 -4 36 6 Z" fill="#facc15" />
                )}
                <circle cx="25" cy="14" r="9" fill="#e2e8f0" />
                {/* Reflective Vest */}
                <rect x="12" y="25" width="26" height="44" rx="6" fill={ppeViolation ? "#475569" : "#22c55e"} />
                {!ppeViolation && (
                  <>
                    <line x1="12" y1="38" x2="38" y2="38" stroke="#fef08a" strokeWidth="3" />
                    <line x1="12" y1="50" x2="38" y2="50" stroke="#fef08a" strokeWidth="3" />
                  </>
                )}
                {/* AI Bounding Box */}
                <rect
                  x="-6"
                  y="-14"
                  width="62"
                  height="96"
                  fill="none"
                  stroke={ppeViolation ? "#ef4444" : "#10b981"}
                  strokeWidth="2"
                />
                <rect
                  x="-6"
                  y="-30"
                  width="126"
                  height="16"
                  fill={ppeViolation ? "#ef4444" : "#10b981"}
                />
                <text x="-2" y="-19" fill="#020617" fontSize="9" fontWeight="900">
                  {ppeViolation ? "NO HELMET • 97.4%" : "PPE OK • 98.4%"}
                </text>
              </g>

              {/* Camera Timestamp Overlay */}
              <text x="12" y="20" fill="#22d3ee" fontSize="10" fontWeight="700" fontFamily="monospace">
                ● REC CAM-01 | VSIP-02 ZONE A
              </text>
            </svg>
          </CardContent>
        </Card>

        {/* CAM-02 Packaging QC */}
        <Card className={isDefectFrame ? "border-amber-500/60 glow-amber" : "border-cyan-500/35"}>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <ScanEye className="h-4 w-4 text-emerald-400" />
                CAM-02: Kiểm định Đóng gói AI QC
              </CardTitle>
              <CardDescription className="tabular-nums">
                Đạt: <strong className="text-emerald-400">{passCount}</strong> • Lỗi loại bỏ:{" "}
                <strong className="text-rose-400">{rejectCount}</strong> • Tỷ lệ đạt: <strong>{yieldPct}%</strong>
              </CardDescription>
            </div>
            <Button size="sm" variant="outline" onClick={() => void triggerQcRejectDemo()}>
              <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
              Kiểm thử Chai lỗi
            </Button>
          </CardHeader>
          <CardContent>
            <svg viewBox="0 0 460 220" className="w-full h-auto rounded-xl bg-slate-950 border border-slate-800">
              <rect width="460" height="220" fill="#070d1a" />
              {/* Conveyor Belt */}
              <rect x="0" y="152" width="460" height="22" fill="#1e293b" />
              <line x1="0" y1="152" x2="460" y2="152" stroke="#38bdf8" strokeWidth="1.5" />

              {/* Inspection Zone Gate */}
              <rect x="180" y="34" width="110" height="118" fill="#0ea5e9" fillOpacity="0.06" stroke="#06b6d4" strokeDasharray="4 4" />
              <text x="235" y="48" textAnchor="middle" fill="#38bdf8" fontSize="9" fontWeight="800">
                VÙNG QUÉT QC AI
              </text>

              {/* Pneumatic Rejector Arm */}
              <rect
                x="215"
                y={isDefectFrame ? "70" : "22"}
                width="40"
                height="16"
                rx="4"
                fill={isDefectFrame ? "#f43f5e" : "#475569"}
                style={{ transition: "all 0.2s ease" }}
              />

              {/* Moving Bottles */}
              {[0, 1, 2, 3].map((idx) => {
                const bx = ((bottleStep * 7 + idx * 115) % 480) - 20;
                const inGate = bx >= 180 && bx <= 265;
                const bad = inGate && isDefectFrame;
                return (
                  <g key={idx} transform={`translate(${bx}, ${bad ? 96 : 92})`}>
                    {/* Cap */}
                    <rect
                      x="8"
                      y={bad ? "4" : "0"}
                      width="14"
                      height="7"
                      rx="2"
                      transform={bad ? "rotate(18 15 4)" : undefined}
                      fill={bad ? "#f43f5e" : "#22d3ee"}
                    />
                    {/* Bottle Body */}
                    <rect x="4" y="8" width="22" height="52" rx="5" fill="#0f172a" stroke={bad ? "#f43f5e" : "#38bdf8"} strokeWidth="1.5" />
                    <rect x="6" y="24" width="18" height="20" fill={bad ? "#be123c" : "#0284c7"} opacity="0.6" />
                    {inGate && (
                      <>
                        <rect x="-4" y="-8" width="38" height="72" fill="none" stroke={bad ? "#ef4444" : "#10b981"} strokeWidth="2" />
                        <rect x="-4" y="-22" width="76" height="14" fill={bad ? "#ef4444" : "#10b981"} />
                        <text x="0" y="-12" fill="#020617" fontSize="8" fontWeight="900">
                          {bad ? "CAP ERR 96.8%" : "QC OK 99.1%"}
                        </text>
                      </>
                    )}
                  </g>
                );
              })}

              <text x="12" y="20" fill="#34d399" fontSize="10" fontWeight="700" fontFamily="monospace">
                ● REC CAM-02 | LINE 01 PACKAGING QC
              </text>
            </svg>
          </CardContent>
        </Card>
      </div>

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
    </div>
  );
}
