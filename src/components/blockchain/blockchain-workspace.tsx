"use client";

import * as React from "react";
import Link from "next/link";
import {
  Blocks,
  ShieldCheck,
  ShieldAlert,
  QrCode,
  Plus,
  RotateCcw,
  AlertTriangle,
  ExternalLink,
  Loader2,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/providers";

interface BlockItem {
  id: string;
  blockNumber: number;
  blockType: string;
  refId: string;
  refCode: string;
  prevHash: string;
  merkleRoot: string;
  txHash: string;
  blockHash: string;
  validatorSignature: string;
  smartContractStatus: string;
  payloadJson: string;
  carbonKgPerBatch: number;
  minedAtIso: string;
  isIntact: boolean;
  canRestore: boolean;
}

interface ChainState {
  valid: boolean;
  totalBlocks: number;
  validBlocks: number;
  tamperedBlockNumber: number | null;
  tamperedBlockId: string | null;
  blocks: BlockItem[];
}

const PAYLOAD_LABELS: Record<string, string> = {
  plant: "Đơn vị vận hành",
  genesisNote: "Thông tin khởi tạo",
  station: "Trạm quan trắc",
  standard: "Quy chuẩn áp dụng",
  phLevel: "Độ pH nước thải",
  wastewaterFlowLpm: "Lưu lượng xả thải (L/phút)",
  pm25UgM3: "Bụi mịn PM2.5 (µg/m³)",
  coPpm: "Khí CO (ppm)",
  nh3Ppm: "Khí NH3 (ppm)",
  qcvnCompliant: "Đạt chuẩn QCVN 40",
  lotNumber: "Số lô sản xuất",
  recipeName: "Công thức sản xuất",
  peakTempC: "Nhiệt độ thanh trùng đỉnh (°C)",
  holdDurationSec: "Thời gian giữ nhiệt CCP (giây)",
  volumeLiters: "Sản lượng mẻ (Lít)",
  haccpStatus: "Thẩm định HACCP",
  tamperedNotice: "Cảnh báo can thiệp trái phép",
};

function formatBlockPayloadRows(payloadJson: string): Array<{ label: string; value: string; alert?: boolean }> {
  try {
    const obj = JSON.parse(payloadJson) as Record<string, unknown>;
    return Object.entries(obj).map(([key, val]) => {
      let formatted = String(val);
      if (typeof val === "boolean") {
        formatted = val ? "Đạt chuẩn" : "Không đạt";
      }
      return {
        label: PAYLOAD_LABELS[key] || key,
        value: formatted,
        alert: key === "tamperedNotice",
      };
    });
  } catch {
    return [{ label: "Dữ liệu khối", value: payloadJson }];
  }
}

export function BlockchainWorkspaceClient({
  initialChain,
  canMint,
  canTamperTest = false,
}: {
  initialChain: ChainState;
  canMint: boolean;
  canTamperTest?: boolean;
}) {
  const { toast } = useToast();
  const [chain, setChain] = React.useState(initialChain);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    setChain(initialChain);
  }, [initialChain]);

  async function handleMintEnvBlock() {
    if (!canMint) {
      toast("Vai trò hiện tại không có quyền ghi nhận khối quan trắc mới.", "warning");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/blockchain", { method: "POST" });
      const json = (await res.json()) as { chain?: ChainState; error?: string };
      if (!res.ok || !json.chain) {
        toast(json.error || "Không thể ghi nhận khối quan trắc mới.", "warning");
        return;
      }
      setChain(json.chain);
      toast(`Đã ghi nhận Khối #${json.chain.totalBlocks - 1} quan trắc QCVN 40 lên Chuỗi khối!`, "success");
    } finally {
      setBusy(false);
    }
  }

  async function handleTamperAction(blockId: string, action: "TAMPER" | "RESTORE") {
    setBusy(true);
    try {
      const res = await fetch("/api/blockchain/tamper-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blockId, action }),
      });
      const json = (await res.json()) as { chain?: ChainState; error?: string };
      if (!res.ok || !json.chain) {
        toast(json.error || "Không thể thực hiện kiểm định.", "warning");
        return;
      }
      setChain(json.chain);
      if (action === "TAMPER") {
        toast("CẢNH BÁO: Blockchain đã phát hiện dữ liệu DB bị sửa trái phép!", "warning");
      } else {
        toast("Đã khôi phục dữ liệu chuẩn — Toàn bộ chuỗi khối hợp lệ 100%!", "success");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <Badge variant="default">Chuỗi khối Truy xuất &amp; Hợp đồng Thông minh</Badge>
            <Badge variant="outline">Merkle Tree • Xác thực PoA • Hộ chiếu QR</Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">
            Chuỗi khối Xác thực Nguồn gốc &amp; Môi trường (Nexus Chain)
          </h1>
          <p className="text-sm text-muted-foreground">
            Mỗi lô thanh trùng HACCP và bản ghi QCVN 40:2011/BTNMT được niêm phong thành Khối bất biến kèm Merkle Root &amp; Mã QR công khai.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {chain.blocks.find((b) => b.blockType === "HACCP_BATCH") && (
            <Link
              href={`/trace/${chain.blocks.find((b) => b.blockType === "HACCP_BATCH")!.refId}`}
              target="_blank"
            >
              <Button variant="outline">
                <QrCode className="h-4 w-4 text-primary" />
                Mở Trang QR Công khai
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </Link>
          )}
          <Button onClick={() => void handleMintEnvBlock()} disabled={!canMint || busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Ghi nhận Khối Quan trắc QCVN
          </Button>
        </div>
      </div>

      {/* Problem Statement & 6-Step Interactive Blockchain Demo Flow */}
      <Card className="border-primary/30 bg-primary/5">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-extrabold text-primary">
            Bài toán &amp; Luồng trình diễn Blockchain (Chống sửa trộm dữ liệu &amp; Truy xuất QR)
          </CardTitle>
          <CardDescription>
            Đảm bảo nhật ký môi trường QCVN &amp; hồ sơ lô sản xuất không thể bị sửa ngầm trong Database. Trình diễn 6 bước trực tiếp ngay bên dưới:
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px]">
            {[
              { step: "1. Ghi dữ liệu", desc: "Bấm Ghi nhận QCVN", active: true },
              { step: "2. Tạo Hash", desc: "Merkle + SHA-256", active: chain.totalBlocks > 0 },
              { step: "3. Sửa trộm DB", desc: "Bấm Giả lập sửa trộm", active: !chain.valid },
              { step: "4. Phát hiện", desc: chain.valid ? "Chờ kiểm thử" : "Bắt được sai lệch!", alert: !chain.valid },
              { step: "5. Khôi phục", desc: "Bấm Khôi phục Block", active: chain.valid && chain.totalBlocks > 0 },
              { step: "6. Tra cứu QR", desc: "/trace/[batchId] công khai", active: true },
            ].map((s) => (
              <div
                key={s.step}
                className={`rounded-xl border p-2.5 ${
                  s.alert
                    ? "border-rose-500 bg-rose-500/15 text-rose-500 font-bold"
                    : s.active
                    ? "border-emerald-500/40 bg-card"
                    : "bg-card/60 text-muted-foreground"
                }`}
              >
                <p className="font-bold">{s.step}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">{s.desc}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Integrity Banner */}
      <div
        className={`rounded-2xl border-2 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          chain.valid
            ? "border-emerald-500/60 bg-emerald-500/10 glow-emerald"
            : "border-rose-500/70 bg-rose-500/15 glow-rose"
        }`}
      >
        <div className="flex items-start gap-3">
          {chain.valid ? (
            <ShieldCheck className="h-7 w-7 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert className="h-7 w-7 text-rose-500 shrink-0 mt-0.5 animate-bounce" />
          )}
          <div>
            <p className={`text-base font-extrabold ${chain.valid ? "text-emerald-400" : "text-rose-400"}`}>
              {chain.valid
                ? `HỢP ĐỒNG THÔNG MINH ĐÃ XÁC THỰC — TOÀN BỘ ${chain.validBlocks}/${chain.totalBlocks} KHỐI NGUYÊN VẸN 100%`
                : `CẢNH BÁO: PHÁT HIỆN SAI LỆCH HASH / MERKLE ROOT TẠI KHỐI #${chain.tamperedBlockNumber}`}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {chain.valid
                ? "Chuỗi băm liên kết prevHash, Merkle Root và Chữ ký Validator khớp hoàn toàn với dữ liệu gốc."
                : "Dữ liệu trong Database không khớp với Merkle Root đã niêm phong — Lô hàng / Hồ sơ bị khóa xác thực!"}
            </p>
          </div>
        </div>
        {!chain.valid && chain.tamperedBlockId && canTamperTest && (
          <Button
            variant="outline"
            onClick={() => void handleTamperAction(chain.tamperedBlockId!, "RESTORE")}
            className="border-emerald-500 text-emerald-400 shrink-0"
          >
            <RotateCcw className="h-4 w-4" />
            Khôi phục Dữ liệu Chuẩn
          </Button>
        )}
      </div>

      {/* Block Cards Explorer */}
      <div className="space-y-4">
        {chain.blocks.map((b) => (
          <Card
            key={b.id}
            className={
              !b.isIntact
                ? "border-rose-500/70 bg-rose-500/10"
                : b.blockType === "HACCP_BATCH"
                ? "border-cyan-500/30"
                : ""
            }
          >
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                <Badge variant="default" className="font-mono text-xs">
                  <Blocks className="h-3.5 w-3.5" />
                  Block #{b.blockNumber}
                </Badge>
                <Badge variant="outline" className="font-mono">
                  {b.blockType}
                </Badge>
                <span className="font-mono font-extrabold text-primary">{b.refCode}</span>
                <Badge variant={b.isIntact ? "success" : "destructive"}>
                  {b.isIntact ? "ĐÃ XÁC THỰC NGUYÊN VẸN" : "PHÁT HIỆN SAI LỆCH DỮ LIỆU"}
                </Badge>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {b.blockType === "HACCP_BATCH" && (
                  <Link href={`/trace/${b.refId}`} target="_blank">
                    <Button size="sm" variant="outline" className="border-cyan-500/40 text-cyan-400">
                      <QrCode className="h-3.5 w-3.5" />
                      Mở Hộ chiếu QR
                      <ExternalLink className="h-3 w-3" />
                    </Button>
                  </Link>
                )}
                {b.blockNumber > 0 && canTamperTest && (
                  b.isIntact ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void handleTamperAction(b.id, "TAMPER")}
                      className="text-amber-400"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Giả lập sửa trộm DB
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void handleTamperAction(b.id, "RESTORE")}
                      className="border-emerald-500 text-emerald-400"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Khôi phục Block
                    </Button>
                  )
                )}
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono">
              <div className="rounded-xl border bg-muted/20 p-3 space-y-1">
                <p className="truncate text-muted-foreground">
                  <strong className="text-foreground">Prev Hash:</strong> {b.prevHash}
                </p>
                <p className="truncate text-cyan-400">
                  <strong className="text-foreground">Merkle Root:</strong> {b.merkleRoot}
                </p>
                <p className="truncate text-emerald-400">
                  <strong className="text-foreground">Block Hash:</strong> {b.blockHash}
                </p>
                <p className="truncate text-muted-foreground">
                  <strong className="text-foreground">Tx Hash:</strong> {b.txHash}
                </p>
                <p className="truncate text-violet-400">
                  <strong className="text-foreground">Validator Sig:</strong> {b.validatorSignature}
                </p>
              </div>
              <div className="rounded-xl border bg-muted/40 p-3 space-y-2.5">
                <div className="flex justify-between text-[11px] text-muted-foreground border-b pb-1.5">
                  <span suppressHydrationWarning>Xác thực lúc: {new Date(b.minedAtIso).toLocaleString("vi-VN")}</span>
                  {b.carbonKgPerBatch > 0 && (
                    <span className="text-emerald-500 font-bold">Phát thải: {b.carbonKgPerBatch} kg CO₂</span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] font-sans">
                  {formatBlockPayloadRows(b.payloadJson).map((item, idx) => (
                    <div key={idx} className="flex flex-col border-b pb-1">
                      <span className="text-muted-foreground text-[10px]">{item.label}</span>
                      <span className={`font-semibold break-words ${item.alert ? "text-rose-500" : "text-foreground"}`}>
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>
                <details className="text-[10px] text-muted-foreground">
                  <summary className="cursor-pointer hover:text-primary select-none">
                    Xem dữ liệu JSON gốc
                  </summary>
                  <pre className="mt-1.5 text-[10px] font-mono text-foreground overflow-x-auto whitespace-pre-wrap break-all bg-background border rounded p-2">
                    {b.payloadJson}
                  </pre>
                </details>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
