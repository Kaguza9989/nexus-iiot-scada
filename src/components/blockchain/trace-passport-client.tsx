"use client";

import * as React from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  ShieldCheck,
  ShieldAlert,
  Leaf,
  Thermometer,
  Clock,
  Blocks,
  AlertTriangle,
  RotateCcw,
  ArrowLeft,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface PassportData {
  batch: {
    id: string;
    batchCode: string;
    lotNumber: string;
    recipeName: string;
    targetTempC: number;
    targetPressureBar: number;
    volumeLiters: number;
    peakTempC: number;
    holdDurationSec: number;
    haccpStatus: string;
    haccpNote: string | null;
    startedAt: string | Date;
    completedAt: string | Date | null;
  };
  block: {
    id: string;
    blockNumber: number;
    prevHash: string;
    merkleRoot: string;
    txHash: string;
    blockHash: string;
    validatorSignature: string;
    payloadJson: string;
    isIntact: boolean;
    minedAtIso: string;
  } | null;
  chainValid: boolean;
  verified: boolean;
  traceUrl: string;
  qrSvg: string;
  carbonKgPerBatch: number;
}

export function TracePassportClient({ initial }: { initial: PassportData }) {
  const [data, setData] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  const [liveTraceUrl, setLiveTraceUrl] = React.useState(initial.traceUrl);
  const [liveQrSvg, setLiveQrSvg] = React.useState(initial.qrSvg);

  React.useEffect(() => {
    const origin =
      typeof window !== "undefined" && window.location?.origin
        ? window.location.origin
        : "";
    if (!origin) return;
    const nextUrl = `${origin}/trace/${data.batch.id}`;
    setLiveTraceUrl(nextUrl);
    let cancelled = false;
    void QRCode.toString(nextUrl, {
      type: "svg",
      margin: 1,
      width: 180,
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
    }).then((svg) => {
      if (!cancelled) {
        setLiveQrSvg(svg);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [data.batch.id]);

  async function runTamperDemo(action: "TAMPER" | "RESTORE") {
    if (!data.block) return;
    setBusy(true);
    try {
      await fetch("/api/blockchain/tamper-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blockId: data.block.id, action }),
      });
      const res = await fetch(`/api/trace/${data.batch.id}`);
      if (res.ok) {
        setData((await res.json()) as PassportData);
      }
    } finally {
      setBusy(false);
    }
  }

  const { batch, block, verified, carbonKgPerBatch } = data;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <Badge variant="default" className="mb-1">
              NEXUS BLOCKCHAIN • DIGITAL PRODUCT PASSPORT
            </Badge>
            <h1 className="text-2xl sm:text-3xl font-extrabold">
              Hộ chiếu Truy xuất Nguồn gốc Lô Sản phẩm
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              Nhà máy Thực phẩm &amp; Đồ uống VSIP-02 (KCN VSIP Bình Dương)
            </p>
          </div>
          <Link href="/blockchain">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4" />
              Về Blockchain Explorer
            </Button>
          </Link>
        </div>

        {/* Verification Status Banner */}
        <div
          className={`rounded-2xl border-2 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            verified
              ? "border-emerald-500/60 bg-emerald-500/10 glow-emerald"
              : "border-rose-500/70 bg-rose-500/15 glow-rose"
          }`}
        >
          <div className="flex items-start gap-3">
            {verified ? (
              <ShieldCheck className="h-8 w-8 text-emerald-400 shrink-0" />
            ) : (
              <ShieldAlert className="h-8 w-8 text-rose-500 shrink-0 animate-bounce" />
            )}
            <div>
              <p className={`font-extrabold text-base ${verified ? "text-emerald-400" : "text-rose-400"}`}>
                {verified
                  ? "XÁC THỰC BẤT BIẾN THÀNH CÔNG — ĐẠT CHUẨN HACCP & MÔI TRƯỜNG XANH"
                  : "CẢNH BÁO ĐỎ: PHÁT HIỆN DỮ LIỆU BỊ SỬA TRÁI PHÉP — KHÓA XÁC THỰC!"}
              </p>
              <p className="text-xs text-slate-300 mt-1">
                {verified
                  ? `Block #${block?.blockNumber ?? 0} khớp hoàn toàn Merkle Root và Chữ ký Validator trên Chuỗi khối.`
                  : "Giá trị Hash hiện tại trong Database không khớp với Merkle Root đã đúc trên Blockchain!"}
              </p>
            </div>
          </div>

          {block && (
            <div className="shrink-0">
              {verified ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void runTamperDemo("TAMPER")}
                  className="text-amber-400 border border-amber-500/40"
                >
                  <AlertTriangle className="h-4 w-4" />
                  Giả lập sửa trộm DB
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void runTamperDemo("RESTORE")}
                  className="border-emerald-500 text-emerald-400"
                >
                  <RotateCcw className="h-4 w-4" />
                  Khôi phục Block hợp lệ
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Main Passport Card + Real Scannable QR Code */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <Card className="md:col-span-8 bg-slate-900/80 border-slate-800">
            <CardHeader>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <CardTitle className="text-lg text-cyan-400 font-mono">
                  {batch.lotNumber || batch.batchCode}
                </CardTitle>
                <Badge variant={batch.haccpStatus === "PASS" ? "success" : "warning"}>
                  HACCP {batch.haccpStatus}
                </Badge>
              </div>
              <p className="text-sm font-bold text-slate-100">{batch.recipeName}</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                  <span className="text-slate-400 flex items-center gap-1">
                    <Thermometer className="h-3.5 w-3.5 text-amber-400" /> Nhiệt đỉnh thực đạt
                  </span>
                  <p className="text-lg font-extrabold font-mono text-white mt-1 tabular-nums">
                    {batch.peakTempC}°C
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                  <span className="text-slate-400 flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-cyan-400" /> Giữ nhiệt CCP
                  </span>
                  <p className="text-lg font-extrabold font-mono text-white mt-1 tabular-nums">
                    {batch.holdDurationSec} giây
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                  <span className="text-slate-400 flex items-center gap-1">
                    <Leaf className="h-3.5 w-3.5 text-emerald-400" /> Carbon Xanh Lô
                  </span>
                  <p className="text-lg font-extrabold font-mono text-emerald-400 mt-1 tabular-nums">
                    {carbonKgPerBatch} kg CO₂
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs space-y-1">
                <p className="font-bold text-slate-300">Thẩm định Chất lượng &amp; Thời gian:</p>
                <p className="text-slate-400">{batch.haccpNote || "Đạt chuẩn CCP thanh trùng VSIP-02."}</p>
                <p suppressHydrationWarning className="font-mono text-[11px] text-slate-500 pt-1">
                  Sản xuất: {new Date(batch.startedAt).toLocaleString("vi-VN")} • Thể tích: {batch.volumeLiters} Lít
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="md:col-span-4 bg-slate-900/80 border-slate-800 flex flex-col items-center justify-center p-5 text-center space-y-3">
            <div
              className="rounded-xl bg-white p-2.5 shadow-lg"
              dangerouslySetInnerHTML={{ __html: liveQrSvg }}
            />
            <div className="space-y-1">
              <p className="text-xs font-extrabold text-white">Mã QR Truy xuất Bất biến</p>
              <p className="text-[11px] font-mono text-slate-400 break-all">{liveTraceUrl}</p>
            </div>
          </Card>
        </div>

        {/* Cryptographic Proof Details */}
        {block && (
          <Card className="bg-slate-900/80 border-slate-800">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Blocks className="h-4 w-4 text-cyan-400" />
                Bằng chứng Mật mã On-Chain (Block #{block.blockNumber})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs font-mono">
              <p className="break-all text-slate-300">
                <strong className="text-slate-500">Previous Hash:</strong> {block.prevHash}
              </p>
              <p className="break-all text-cyan-400">
                <strong className="text-slate-500">Merkle Root:</strong> {block.merkleRoot}
              </p>
              <p className="break-all text-emerald-400">
                <strong className="text-slate-500">Block Hash:</strong> {block.blockHash}
              </p>
              <p className="break-all text-violet-400">
                <strong className="text-slate-500">Validator Sig:</strong> {block.validatorSignature}
              </p>
              <pre className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-[11px] text-slate-300 overflow-x-auto mt-2">
                {block.payloadJson}
              </pre>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
