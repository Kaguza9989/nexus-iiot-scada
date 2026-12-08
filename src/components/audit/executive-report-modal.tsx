"use client";

import * as React from "react";
import { Printer, X, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

interface EsgRow {
  parameter: string;
  standard: string;
  limitLabel: string;
  unit: string;
  min: number;
  avg: number;
  max: number;
  compliant: boolean;
}

interface AuditRow {
  id: string;
  actorEmail: string | null;
  action: string;
  targetDeviceCode: string | null;
  currentHash?: string;
  createdAt: string | Date;
}

interface EnvLedgerRow {
  id: string;
  currentHash: string;
  sealedAtIso: string;
  phLevel: number;
  qcvnCompliant: boolean;
}

interface LatestHandover {
  shiftName: string;
  supervisorName: string;
  nextEngineerName: string;
  totalKwh: number;
  batchesCompleted: number;
  handoverNotes: string;
  signedAt: string | Date;
}

function DeterministicQrSvg({ seed }: { seed: string }) {
  const cells = React.useMemo(() => {
    const arr: boolean[] = [];
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const isFinder =
          (r < 3 && c < 3) || (r < 3 && c >= 6) || (r >= 6 && c < 3);
        if (isFinder) {
          arr.push(true);
        } else {
          const ch = seed.charCodeAt((r * 9 + c) % Math.max(1, seed.length)) || 65;
          arr.push((ch + r * 3 + c * 7) % 2 === 0);
        }
      }
    }
    return arr;
  }, [seed]);

  return (
    <svg width="72" height="72" viewBox="0 0 90 90" className="border border-slate-300 bg-white p-1 shrink-0">
      {cells.map((on, idx) =>
        on ? (
          <rect
            key={idx}
            x={(idx % 9) * 10}
            y={Math.floor(idx / 9) * 10}
            width="9"
            height="9"
            fill="#0f172a"
          />
        ) : null
      )}
    </svg>
  );
}

export function ExecutiveReportModal({
  open,
  onClose,
  esg,
  logs,
  envLedger,
  latestHandover,
}: {
  open: boolean;
  onClose: () => void;
  esg: EsgRow[];
  logs: AuditRow[];
  envLedger: EnvLedgerRow[];
  latestHandover: LatestHandover | null;
}) {
  React.useEffect(() => {
    if (open) {
      document.body.classList.add("printing-executive-report");
    } else {
      document.body.classList.remove("printing-executive-report");
    }
    return () => document.body.classList.remove("printing-executive-report");
  }, [open]);

  if (!open) return null;

  const rootEnvHash = envLedger[0]?.currentHash || "GENESIS";
  const rootAuditHash = logs.find((l) => l.currentHash)?.currentHash || "GENESIS";
  const reportCode = `VSIP02-ESG-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}`;

  return (
    <div className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-sm overflow-y-auto p-4 sm:p-8">
      <div className="max-w-4xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-700 bg-slate-950 p-4 text-slate-100 no-print">
          <div>
            <h3 className="font-extrabold text-base">
              Xem trước Bản in Chuẩn Doanh nghiệp A4 (Executive Compliance Report)
            </h3>
            <p className="text-xs text-slate-400">
              Bấm In / Lưu PDF để xuất hồ sơ đối soát Sở TN&amp;MT và Biên bản Bàn giao Ca trực.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={() => window.print()} className="font-bold">
              <Printer className="h-4 w-4" />
              In / Lưu PDF (A4)
            </Button>
            <Button variant="outline" onClick={onClose}>
              <X className="h-4 w-4" />
              Đóng
            </Button>
          </div>
        </div>

        {/* Printable A4 Sheet */}
        <div className="executive-print-sheet rounded-2xl bg-white text-slate-900 p-8 sm:p-10 shadow-2xl space-y-6 border border-slate-200">
          {/* Formal Header */}
          <div className="flex flex-col sm:flex-row justify-between gap-4 border-b-2 border-slate-800 pb-4">
            <div className="space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                NHÀ MÁY THỰC PHẨM &amp; ĐỒ UỐNG VSIP-02
              </p>
              <p className="text-[11px] text-slate-600">
                KCN VSIP II, Bình Dương • Hệ thống Giám sát NEXUS SCADA Enterprise
              </p>
              <p className="text-[11px] font-mono text-slate-500">Số hiệu: {reportCode}</p>
            </div>
            <div className="text-left sm:text-center space-y-0.5">
              <p className="text-xs font-extrabold uppercase">
                CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
              </p>
              <p className="text-[11px] font-bold underline underline-offset-4">
                Độc lập - Tự do - Hạnh phúc
              </p>
              <p className="text-[11px] text-slate-600 pt-1">
                Ngày lập: {new Date().toLocaleDateString("vi-VN")}
              </p>
            </div>
          </div>

          <div className="text-center space-y-1">
            <h2 className="text-lg sm:text-xl font-extrabold uppercase tracking-tight">
              BÁO CÁO TUÂN THỦ MÔI TRƯỜNG QCVN &amp; BÀN GIAO CA VẬN HÀNH
            </h2>
            <p className="text-xs text-slate-600">
              Đối soát số liệu quan trắc tự động QCVN 40:2011/BTNMT (Cột A) &amp; Sổ cái Niêm phong SHA-256
            </p>
          </div>

          {/* 1. QCVN Summary Table */}
          <div className="space-y-2">
            <h4 className="text-xs font-extrabold uppercase text-slate-800">
              I. Bảng Tổng hợp Thông số Môi trường &amp; Xả thải
            </h4>
            <table className="w-full text-left border-collapse text-xs border border-slate-300">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300">
                  <th className="py-2 px-2.5 border-r border-slate-300">Chỉ tiêu</th>
                  <th className="py-2 px-2.5 border-r border-slate-300">Quy chuẩn</th>
                  <th className="py-2 px-2.5 border-r border-slate-300">Giới hạn</th>
                  <th className="py-2 px-2.5 border-r border-slate-300 text-center">Min / TB / Max</th>
                  <th className="py-2 px-2.5 text-center">Kết luận</th>
                </tr>
              </thead>
              <tbody>
                {esg.map((r) => (
                  <tr key={r.parameter} className="border-b border-slate-200">
                    <td className="py-1.5 px-2.5 border-r border-slate-200 font-bold">{r.parameter}</td>
                    <td className="py-1.5 px-2.5 border-r border-slate-200">{r.standard}</td>
                    <td className="py-1.5 px-2.5 border-r border-slate-200">{r.limitLabel}</td>
                    <td className="py-1.5 px-2.5 border-r border-slate-200 text-center font-mono tabular-nums">
                      {r.min} / <strong>{r.avg}</strong> / {r.max} {r.unit}
                    </td>
                    <td className="py-1.5 px-2.5 text-center font-bold">
                      {r.compliant ? "ĐẠT CHUẨN" : "VƯỢT NGƯỠNG"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 2. SHA-256 Integrity Seal */}
          <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 flex items-center justify-between gap-4">
            <div className="space-y-1 text-xs">
              <p className="font-extrabold uppercase text-emerald-700 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4" />
                II. Chứng thực Toàn vẹn Sổ cái Mật mã SHA-256
              </p>
              <p className="font-mono text-[11px] break-all text-slate-700">
                Root Hash Quan trắc Môi trường: <strong>{rootEnvHash}</strong>
              </p>
              <p className="font-mono text-[11px] break-all text-slate-700">
                Root Hash Nhật ký SOE: <strong>{rootAuditHash}</strong>
              </p>
            </div>
            <DeterministicQrSvg seed={rootEnvHash + rootAuditHash} />
          </div>

          {/* 3. Latest Shift Handover & Recent SOE */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-slate-300 p-3 space-y-1">
              <p className="font-extrabold uppercase text-slate-800">III. Bàn giao Ca trực Gần nhất</p>
              {latestHandover ? (
                <>
                  <p>
                    <strong>{latestHandover.shiftName}</strong> — {latestHandover.supervisorName} →{" "}
                    {latestHandover.nextEngineerName}
                  </p>
                  <p className="font-mono text-[11px] text-slate-600">
                    Điện năng: {latestHandover.totalKwh} kWh • Mẻ xong: {latestHandover.batchesCompleted}
                  </p>
                  <p className="text-slate-700 italic">&ldquo;{latestHandover.handoverNotes}&rdquo;</p>
                </>
              ) : (
                <p className="text-slate-500">Chưa có biên bản ca trực.</p>
              )}
            </div>

            <div className="rounded-xl border border-slate-300 p-3 space-y-1">
              <p className="font-extrabold uppercase text-slate-800">IV. Sự kiện SOE Gần nhất</p>
              <div className="space-y-0.5 text-[11px] font-mono">
                {logs.slice(0, 4).map((l) => (
                  <p key={l.id} className="truncate">
                    • {new Date(l.createdAt).toLocaleTimeString("vi-VN")} — {l.action} ({l.targetDeviceCode || "SYS"})
                  </p>
                ))}
              </div>
            </div>
          </div>

          {/* 4. Formal Signatures */}
          <div className="grid grid-cols-3 gap-4 pt-4 text-center text-xs">
            <div className="space-y-14">
              <p className="font-extrabold uppercase">Trưởng ca Vận hành</p>
              <p className="text-slate-500 italic">(Ký và ghi rõ họ tên)</p>
            </div>
            <div className="space-y-14">
              <p className="font-extrabold uppercase">Thanh tra An toàn &amp; HSE</p>
              <p className="text-slate-500 italic">(Ký xác thực SHA-256)</p>
            </div>
            <div className="space-y-14">
              <p className="font-extrabold uppercase">Giám đốc Nhà máy VSIP-02</p>
              <p className="text-slate-500 italic">(Phê duyệt &amp; Đóng dấu)</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
