"use client";

import * as React from "react";
import { Camera, ShieldAlert, ScanEye, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const LiveVisionCameras = React.memo(function LiveVisionCameras({
  ppeViolation,
  passCount,
  rejectCount,
  forceDefect,
  onTogglePpe,
  onTriggerQcReject,
}: {
  ppeViolation: boolean;
  passCount: number;
  rejectCount: number;
  forceDefect: boolean;
  onTogglePpe: () => void;
  onTriggerQcReject: () => void;
}) {
  const [workerX, setWorkerX] = React.useState(130);
  const [bottleStep, setBottleStep] = React.useState(0);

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

  const isDefectFrame =
    forceDefect || (bottleStep >= 24 && bottleStep <= 36 && rejectCount % 2 === 0);
  const yieldPct = ((passCount / Math.max(1, passCount + rejectCount)) * 100).toFixed(2);

  return (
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
            onClick={onTogglePpe}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            {ppeViolation ? "Khôi phục PPE" : "Mô phỏng Vi phạm PPE"}
          </Button>
        </CardHeader>
        <CardContent>
          <svg viewBox="0 0 460 220" className="w-full h-auto rounded-xl bg-slate-950 border border-slate-800">
            <rect width="460" height="220" fill="#070d1a" />
            <rect
              x="275"
              y="36"
              width="165"
              height="164"
              rx="8"
              fill="#450a0a"
              fillOpacity="0.35"
              stroke="#ef4444"
              strokeDasharray="5 4"
            />
            <text x="357" y="54" textAnchor="middle" fill="#fca5a5" fontSize="9" fontWeight="800">
              VÙNG CẤM LOTO / ÁP SUẤT CAO
            </text>

            <g transform={`translate(${workerX}, 78)`}>
              {!ppeViolation && <path d="M 14 6 Q 25 -4 36 6 Z" fill="#facc15" />}
              <circle cx="25" cy="14" r="9" fill="#e2e8f0" />
              <rect
                x="12"
                y="25"
                width="26"
                height="44"
                rx="6"
                fill={ppeViolation ? "#475569" : "#22c55e"}
              />
              {!ppeViolation && (
                <>
                  <line x1="12" y1="38" x2="38" y2="38" stroke="#fef08a" strokeWidth="3" />
                  <line x1="12" y1="50" x2="38" y2="50" stroke="#fef08a" strokeWidth="3" />
                </>
              )}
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
              <strong className="text-rose-400">{rejectCount}</strong> • Tỷ lệ đạt:{" "}
              <strong>{yieldPct}%</strong>
            </CardDescription>
          </div>
          <Button size="sm" variant="outline" onClick={onTriggerQcReject}>
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
            Kiểm thử Chai lỗi
          </Button>
        </CardHeader>
        <CardContent>
          <svg viewBox="0 0 460 220" className="w-full h-auto rounded-xl bg-slate-950 border border-slate-800">
            <rect width="460" height="220" fill="#070d1a" />
            <rect x="0" y="152" width="460" height="22" fill="#1e293b" />
            <line x1="0" y1="152" x2="460" y2="152" stroke="#38bdf8" strokeWidth="1.5" />

            <rect
              x="180"
              y="34"
              width="110"
              height="118"
              fill="#0ea5e9"
              fillOpacity="0.06"
              stroke="#06b6d4"
              strokeDasharray="4 4"
            />
            <text x="235" y="48" textAnchor="middle" fill="#38bdf8" fontSize="9" fontWeight="800">
              VÙNG QUÉT QC AI
            </text>

            <rect
              x="215"
              y={isDefectFrame ? "70" : "22"}
              width="40"
              height="16"
              rx="4"
              fill={isDefectFrame ? "#f43f5e" : "#475569"}
              style={{ transition: "all 0.2s ease" }}
            />

            {[0, 1, 2, 3].map((idx) => {
              const bx = ((bottleStep * 7 + idx * 115) % 480) - 20;
              const inGate = bx >= 180 && bx <= 265;
              const bad = inGate && isDefectFrame;
              return (
                <g key={idx} transform={`translate(${bx}, ${bad ? 96 : 92})`}>
                  <rect
                    x="8"
                    y={bad ? "4" : "0"}
                    width="14"
                    height="7"
                    rx="2"
                    transform={bad ? "rotate(18 15 4)" : undefined}
                    fill={bad ? "#f43f5e" : "#22d3ee"}
                  />
                  <rect
                    x="4"
                    y="8"
                    width="22"
                    height="52"
                    rx="5"
                    fill="#0f172a"
                    stroke={bad ? "#f43f5e" : "#38bdf8"}
                    strokeWidth="1.5"
                  />
                  <rect
                    x="6"
                    y="24"
                    width="18"
                    height="20"
                    fill={bad ? "#be123c" : "#0284c7"}
                    opacity="0.6"
                  />
                  {inGate && (
                    <>
                      <rect
                        x="-4"
                        y="-8"
                        width="38"
                        height="72"
                        fill="none"
                        stroke={bad ? "#ef4444" : "#10b981"}
                        strokeWidth="2"
                      />
                      <rect
                        x="-4"
                        y="-22"
                        width="76"
                        height="14"
                        fill={bad ? "#ef4444" : "#10b981"}
                      />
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
  );
});
