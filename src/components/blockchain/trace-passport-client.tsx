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
  ArrowLeft,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ThemeToggle } from "@/components/providers";
import { LangToggle } from "@/components/i18n-context";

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
  journeyStages?: Array<{
    index: number;
    name: string;
    description: string;
    completed: boolean;
  }>;
  envReadings?: Array<{
    id: string;
    stationCode: string;
    phLevel: number;
    wastewaterFlowLpm: number;
    pm25UgM3: number;
    coPpm: number;
    nh3Ppm: number;
    qcvnCompliant: boolean;
    prevHash: string;
    currentHash: string;
    sealedAtIso: string;
    hashIntact: boolean;
  }>;
}

export function TracePassportClient({ initial }: { initial: PassportData }) {
  const [liveTraceUrl, setLiveTraceUrl] = React.useState(initial.traceUrl);
  const [liveQrSvg, setLiveQrSvg] = React.useState(initial.qrSvg);

  React.useEffect(() => {
    const origin =
      typeof window !== "undefined" && window.location?.origin
        ? window.location.origin
        : "";
    if (!origin) return;
    const nextUrl = `${origin}/trace/${initial.batch.id}`;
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
  }, [initial.batch.id]);

  const {
    batch,
    block,
    verified,
    carbonKgPerBatch,
    journeyStages = [],
    envReadings = [],
  } = initial;

  return (
    <div className="min-h-screen bg-background text-foreground py-8 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <Badge variant="default" className="mb-1">
              NEXUS BLOCKCHAIN • DIGITAL PRODUCT PASSPORT
            </Badge>
            <h1 className="text-2xl sm:text-3xl font-extrabold">
              Hộ chiếu Truy xuất Nguồn gốc Lô Sản phẩm
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Nhà máy Thực phẩm &amp; Đồ uống VSIP-02 (KCN VSIP Bình Dương)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <LangToggle />
            <ThemeToggle />
            <Link href="/blockchain">
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-4 w-4" />
                Về Blockchain Explorer
              </Button>
            </Link>
          </div>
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
              <ShieldCheck className="h-8 w-8 text-emerald-500 shrink-0" />
            ) : (
              <ShieldAlert className="h-8 w-8 text-rose-500 shrink-0 animate-bounce" />
            )}
            <div>
              <p className={`font-extrabold text-base ${verified ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}`}>
                {verified
                  ? "TRẠNG THÁI XÁC THỰC: TOÀN VẸN 100% — ĐẠT CHUẨN HACCP & MÔI TRƯỜNG"
                  : "TRẠNG THÁI XÁC THỰC: ĐÃ BỊ THAY ĐỔI — PHÁT HIỆN SAI LỆCH DỮ LIỆU!"}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {verified
                  ? `Block #${block?.blockNumber ?? 0} khớp hoàn toàn Merkle Root và Chữ ký Validator trên Chuỗi khối.`
                  : "Giá trị Hash hiện tại trong Database không khớp với Merkle Root đã đúc trên Blockchain!"}
              </p>
            </div>
          </div>

          <Badge variant={verified ? "success" : "destructive"} className="shrink-0">
            {verified ? "Toàn vẹn • Read-Only" : "Đã bị thay đổi • Read-Only"}
          </Badge>
        </div>

        {/* Main Passport Card + Real Scannable QR Code */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <Card className="md:col-span-8">
            <CardHeader>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <CardTitle className="text-lg text-primary font-mono">
                  {batch.lotNumber || batch.batchCode}
                </CardTitle>
                <Badge variant={batch.haccpStatus === "PASS" ? "success" : "warning"}>
                  HACCP {batch.haccpStatus}
                </Badge>
              </div>
              <p className="text-sm font-bold">{batch.recipeName}</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl border bg-muted/30 p-3">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <Thermometer className="h-3.5 w-3.5 text-amber-500" /> Nhiệt đỉnh thực đạt
                  </span>
                  <p className="text-lg font-extrabold font-mono mt-1 tabular-nums">
                    {batch.peakTempC}°C
                  </p>
                </div>
                <div className="rounded-xl border bg-muted/30 p-3">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-primary" /> Giữ nhiệt CCP
                  </span>
                  <p className="text-lg font-extrabold font-mono mt-1 tabular-nums">
                    {batch.holdDurationSec} giây
                  </p>
                </div>
                <div className="rounded-xl border bg-muted/30 p-3">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <Leaf className="h-3.5 w-3.5 text-emerald-500" /> Carbon Xanh Lô
                  </span>
                  <p className="text-lg font-extrabold font-mono text-emerald-500 mt-1 tabular-nums">
                    {carbonKgPerBatch} kg CO₂
                  </p>
                </div>
              </div>

              <div className="rounded-xl border bg-muted/20 p-3.5 text-xs space-y-1">
                <p className="font-bold">Thẩm định Chất lượng &amp; Thời gian:</p>
                <p className="text-muted-foreground">{batch.haccpNote || "Đạt chuẩn CCP thanh trùng VSIP-02."}</p>
                <p suppressHydrationWarning className="font-mono text-[11px] text-muted-foreground pt-1">
                  Sản xuất: {new Date(batch.startedAt).toLocaleString("vi-VN")} • Thể tích: {batch.volumeLiters} Lít
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="md:col-span-4 flex flex-col items-center justify-center p-5 text-center space-y-3">
            <div
              className="rounded-xl bg-white p-2.5 shadow-lg border"
              dangerouslySetInnerHTML={{ __html: liveQrSvg }}
            />
            <div className="space-y-1">
              <p className="text-xs font-extrabold">Mã QR Truy xuất Bất biến</p>
              <p className="text-[11px] font-mono text-muted-foreground break-all">{liveTraceUrl}</p>
            </div>
          </Card>
        </div>

        {/* Batch Journey Stages */}
        {journeyStages.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Hành trình Sản xuất &amp; Kiểm soát Điểm tới hạn (HACCP)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {journeyStages.map((st) => (
                  <div
                    key={st.index}
                    className={`rounded-xl border p-3 text-xs space-y-1 ${
                      st.completed
                        ? "border-emerald-500/40 bg-emerald-500/5"
                        : "bg-muted/30"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-primary">Bước {st.index}</span>
                      <Badge variant={st.completed ? "success" : "secondary"} className="text-[10px]">
                        {st.completed ? "Hoàn tất" : "Đang chờ"}
                      </Badge>
                    </div>
                    <p className="font-bold">{st.name}</p>
                    <p className="text-muted-foreground leading-snug">{st.description}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Environmental Data Sealed with SHA-256 Hash */}
        {envReadings.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Leaf className="h-4 w-4 text-emerald-500" />
                Dữ liệu Quan trắc Môi trường Niêm phong Hash SHA-256
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {envReadings.map((env) => (
                <div
                  key={env.id}
                  className="rounded-xl border bg-muted/25 p-3 text-xs flex flex-col md:flex-row md:items-center justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-primary">{env.stationCode}</span>
                      <Badge variant={env.qcvnCompliant ? "success" : "destructive"} className="text-[10px]">
                        {env.qcvnCompliant ? "Đạt QCVN" : "Vượt ngưỡng"}
                      </Badge>
                      <Badge variant={env.hashIntact ? "success" : "destructive"} className="text-[10px]">
                        {env.hashIntact ? "Hash Toàn vẹn" : "Hash Sai lệch"}
                      </Badge>
                    </div>
                    <p className="font-mono">
                      pH: <strong>{env.phLevel.toFixed(2)}</strong> • PM2.5:{" "}
                      <strong>{env.pm25UgM3.toFixed(1)} µg/m³</strong> • CO:{" "}
                      <strong>{env.coPpm.toFixed(1)} ppm</strong> • NH₃:{" "}
                      <strong>{env.nh3Ppm.toFixed(1)} ppm</strong>
                    </p>
                  </div>
                  <div className="text-[11px] font-mono text-muted-foreground md:text-right">
                    <p suppressHydrationWarning>{new Date(env.sealedAtIso).toLocaleString("vi-VN")}</p>
                    <p className="text-emerald-600 dark:text-emerald-400 truncate max-w-xs" title={env.currentHash}>
                      SHA-256: {env.currentHash.slice(0, 22)}...
                    </p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Cryptographic Proof Details */}
        {block && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Blocks className="h-4 w-4 text-primary" />
                Bằng chứng Mật mã On-Chain (Block #{block.blockNumber})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs font-mono">
              <p className="break-all">
                <strong className="text-muted-foreground">Previous Hash:</strong> {block.prevHash}
              </p>
              <p className="break-all text-primary">
                <strong className="text-muted-foreground">Merkle Root:</strong> {block.merkleRoot}
              </p>
              <p className="break-all text-emerald-500">
                <strong className="text-muted-foreground">Block Hash:</strong> {block.blockHash}
              </p>
              <p className="break-all text-violet-500">
                <strong className="text-muted-foreground">Validator Sig:</strong> {block.validatorSignature}
              </p>
              <pre className="rounded-xl border bg-muted/40 p-3 text-[11px] overflow-x-auto mt-2">
                {block.payloadJson}
              </pre>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
