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

export function BlockchainWorkspaceClient({
  initialChain,
  canMint,
}: {
  initialChain: ChainState;
  canMint: boolean;
}) {
  const { toast } = useToast();
  const [chain, setChain] = React.useState(initialChain);
  const [busy, setBusy] = React.useState(false);

  async function handleMintEnvBlock() {
    if (!canMint) {
      toast("Vai trò hiện tại không có quyền đúc Block mới.", "warning");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/blockchain", { method: "POST" });
      const json = (await res.json()) as { chain?: ChainState; error?: string };
      if (!res.ok || !json.chain) {
        toast(json.error || "Không thể đúc Block mới.", "warning");
        return;
      }
      setChain(json.chain);
      toast(`Đã đúc Block #${json.chain.totalBlocks - 1} QCVN 40 lên Chuỗi khối!`, "success");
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
            <Badge variant="default">Blockchain Traceability &amp; Smart Contract</Badge>
            <Badge variant="outline">Merkle Tree • Validator PoA • QR Passport</Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">
            Chuỗi khối Xác thực Nguồn gốc &amp; Môi trường (Nexus Chain)
          </h1>
          <p className="text-sm text-muted-foreground">
            Mỗi lô thanh trùng HACCP và bản ghi QCVN 40:2011/BTNMT được đúc thành Block bất biến kèm Merkle Root &amp; Mã QR công khai.
          </p>
        </div>

        <Button onClick={() => void handleMintEnvBlock()} disabled={!canMint || busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Đúc Block QCVN 40 ngay
        </Button>
      </div>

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
                ? `SMART CONTRACT VERIFIED — TOÀN BỘ ${chain.validBlocks}/${chain.totalBlocks} BLOCK NGUYÊN VẸN 100%`
                : `CẢNH BÁO: PHÁT HIỆN SAI LỆCH HASH / MERKLE ROOT TẠI BLOCK #${chain.tamperedBlockNumber}`}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {chain.valid
                ? "Chuỗi băm liên kết prevHash, Merkle Root và Chữ ký Validator khớp hoàn toàn với dữ liệu gốc."
                : "Dữ liệu trong Database không khớp với Merkle Root đã niêm phong — Lô hàng / Hồ sơ bị khóa xác thực!"}
            </p>
          </div>
        </div>
        {!chain.valid && chain.tamperedBlockId && (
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
                  {b.isIntact ? "SMART CONTRACT VERIFIED" : "HASH MISMATCH (TAMPERED)"}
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
                {b.blockNumber > 0 && (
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
              <div className="rounded-xl border bg-slate-950/80 p-3 space-y-1">
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span suppressHydrationWarning>Mined: {new Date(b.minedAtIso).toLocaleString("vi-VN")}</span>
                  {b.carbonKgPerBatch > 0 && (
                    <span className="text-emerald-400 font-bold">Carbon: {b.carbonKgPerBatch} kg CO₂</span>
                  )}
                </div>
                <pre className="text-[11px] text-slate-200 overflow-x-auto whitespace-pre-wrap break-all">
                  {b.payloadJson}
                </pre>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
