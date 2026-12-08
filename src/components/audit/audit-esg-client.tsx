"use client";

import * as React from "react";
import {
  ClipboardCheck,
  Download,
  Printer,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Lock,
  Loader2,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/providers";
import { ExecutiveReportModal } from "@/components/audit/executive-report-modal";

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
  actorRole: string | null;
  action: string;
  targetDeviceCode: string | null;
  newStateJson: string | null;
  source: string;
  ipAddress: string;
  severity: string;
  prevHash?: string;
  currentHash?: string;
  createdAt: string | Date;
}

interface EnvLedgerRow {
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
  createdAt: string | Date;
}

interface VerifyReport {
  valid: boolean;
  verifiedAt: string;
  certificateTitle: string;
  auditChain: { total: number; validCount: number; brokenId: string | null; latestHash: string };
  envChain: { total: number; validCount: number; brokenId: string | null; latestHash: string };
}

interface LatestHandoverRow {
  shiftName: string;
  supervisorName: string;
  nextEngineerName: string;
  totalKwh: number;
  batchesCompleted: number;
  handoverNotes: string;
  signedAt: string | Date;
}

export function AuditEsgClient({
  esg,
  logs,
  envLedger,
  latestHandover,
  userRole,
}: {
  esg: EsgRow[];
  logs: AuditRow[];
  envLedger: EnvLedgerRow[];
  latestHandover: LatestHandoverRow | null;
  userRole: string;
}) {
  const { toast } = useToast();
  const [verifying, setVerifying] = React.useState(false);
  const [verifyReport, setVerifyReport] = React.useState<VerifyReport | null>(null);
  const [reportModalOpen, setReportModalOpen] = React.useState(false);

  const canVerify = userRole === "PLANT_DIRECTOR" || userRole === "SAFETY_AUDITOR";

  async function handleVerifyLedger() {
    if (!canVerify) {
      toast("Chỉ Thanh tra An toàn (SAFETY_AUDITOR) hoặc Giám đốc mới được xác thực sổ cái.", "warning");
      return;
    }
    setVerifying(true);
    try {
      const res = await fetch("/api/audit/verify", { method: "POST" });
      const json = (await res.json()) as { report?: VerifyReport; error?: string };
      if (!res.ok || !json.report) {
        toast(json.error || "Không thể xác thực chuỗi hash.", "warning");
        return;
      }
      setVerifyReport(json.report);
      toast(
        json.report.valid
          ? "Xác thực SHA-256 thành công: Dữ liệu nguyên vẹn 100%!"
          : "Phát hiện bất thường trong chuỗi Hash!",
        json.report.valid ? "success" : "warning"
      );
    } finally {
      setVerifying(false);
    }
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Badge variant="success" className="mb-1">
            QCVN &amp; OT Audit Compliance
          </Badge>
          <h1 className="text-2xl font-extrabold">
            Nhật ký Sự kiện &amp; Thao tác (SOE Log) &amp; Báo cáo Tuân thủ ESG
          </h1>
          <p className="text-sm text-muted-foreground">
            Nhà máy Thực phẩm &amp; Đồ uống VSIP-02 (KCN VSIP Bình Dương) — Truy vết sự kiện SOE (LOTO, E-STOP, Auto-Interlock, Bàn giao ca) và đối chiếu chuẩn QCVN 40:2011/BTNMT (Cột A) &amp; QCVN 05:2023/BTNMT / OSHA.
          </p>
        </div>

        <div className="flex items-center gap-2.5 no-print">
          <Button variant="outline" onClick={() => setReportModalOpen(true)}>
            <Printer className="h-4 w-4" />
            Xem trước &amp; In Báo cáo A4
          </Button>
          <a href="/api/audit/export">
            <Button>
              <Download className="h-4 w-4" />
              Xuất CSV ESG &amp; Audit
            </Button>
          </a>
        </div>
      </div>

      {/* V4.0 SHA-256 Tamper-Proof Compliance Ledger */}
      <Card className="border-emerald-500/35">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-emerald-500">
              <ShieldCheck className="h-5 w-5" />
              Niêm phong SHA-256 &amp; Xác thực Toàn vẹn Sổ cái (Hash Chaining)
            </CardTitle>
            <CardDescription>
              Mỗi bản ghi xả thải QCVN &amp; nhật ký SOE được băm liên kết <code className="font-mono">SHA256(prevHash + payload + timestamp)</code> chống sửa đổi hồi tố.
            </CardDescription>
          </div>
          <Button
            onClick={() => void handleVerifyLedger()}
            disabled={!canVerify || verifying}
            className="shrink-0 font-bold"
          >
            {verifying ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
            Xác thực Toàn vẹn Chuỗi Dữ liệu
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {!canVerify && (
            <p className="text-xs text-muted-foreground">
              Chức năng ký chứng thực kiểm định toàn vẹn dành cho vai trò <strong>Thanh tra An toàn (SAFETY_AUDITOR)</strong> hoặc <strong>Giám đốc Nhà máy</strong>.
            </p>
          )}

          {verifyReport && (
            <div
              className={`rounded-2xl border-2 p-4 space-y-2 ${
                verifyReport.valid
                  ? "border-emerald-500/60 bg-emerald-500/10"
                  : "border-rose-500/60 bg-rose-500/10"
              }`}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className={`font-extrabold text-sm ${verifyReport.valid ? "text-emerald-500" : "text-rose-500"}`}>
                  {verifyReport.certificateTitle}
                </p>
                <span className="text-[11px] font-mono text-muted-foreground">
                  Kiểm định lúc: {new Date(verifyReport.verifiedAt).toLocaleString("vi-VN")}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
                <div className="rounded-xl border bg-background/70 p-2.5">
                  <p>Chuỗi Sổ cái Xả thải QCVN: <strong>{verifyReport.envChain.validCount}/{verifyReport.envChain.total} khối hợp lệ</strong></p>
                  <p className="text-[11px] text-muted-foreground truncate">Root Hash: {verifyReport.envChain.latestHash}</p>
                </div>
                <div className="rounded-xl border bg-background/70 p-2.5">
                  <p>Chuỗi Nhật ký Thao tác SOE: <strong>{verifyReport.auditChain.validCount}/{verifyReport.auditChain.total} khối hợp lệ</strong></p>
                  <p className="text-[11px] text-muted-foreground truncate">Root Hash: {verifyReport.auditChain.latestHash}</p>
                </div>
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b uppercase text-muted-foreground">
                  <th className="py-2.5 px-3">Thời điểm Niêm phong</th>
                  <th className="py-2.5 px-3">pH Nước thải</th>
                  <th className="py-2.5 px-3">Lưu lượng xả</th>
                  <th className="py-2.5 px-3">PM2.5 / CO / NH3</th>
                  <th className="py-2.5 px-3 text-center">QCVN 40</th>
                  <th className="py-2.5 px-3">Mã băm SHA-256 (Rút gọn)</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {envLedger.map((row) => (
                  <tr key={row.id} className="hover:bg-muted/40">
                    <td suppressHydrationWarning className="py-2.5 px-3 font-mono whitespace-nowrap">
                      {new Date(row.sealedAtIso).toLocaleString("vi-VN")}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-cyan-400">
                      {row.phLevel.toFixed(2)} pH
                    </td>
                    <td className="py-2.5 px-3 font-mono">{row.wastewaterFlowLpm.toFixed(1)} L/p</td>
                    <td className="py-2.5 px-3 font-mono text-muted-foreground">
                      {row.pm25UgM3} µg/m³ • {row.coPpm} / {row.nh3Ppm} ppm
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <Badge variant={row.qcvnCompliant ? "success" : "destructive"} className="text-[10px]">
                        {row.qcvnCompliant ? "ĐẠT" : "VƯỢT"}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-emerald-500">
                      #{row.currentHash.slice(0, 14)}…
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* ESG QCVN Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            Báo cáo Tuân thủ Môi trường theo Quy chuẩn Việt Nam (QCVN)
          </CardTitle>
          <CardDescription>
            Thống kê Min / Trung bình / Max từ chuỗi dữ liệu Telemetry thực tế lưu trong Database
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b text-xs uppercase text-muted-foreground">
                  <th className="py-3 px-3">Chỉ tiêu Môi trường</th>
                  <th className="py-3 px-3">Quy chuẩn Áp dụng</th>
                  <th className="py-3 px-3">Ngưỡng Cho phép</th>
                  <th className="py-3 px-3 text-center">Min</th>
                  <th className="py-3 px-3 text-center">Trung bình</th>
                  <th className="py-3 px-3 text-center">Max</th>
                  <th className="py-3 px-3 text-right">Kết luận</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {esg.map((row) => (
                  <tr key={row.parameter} className="hover:bg-muted/40">
                    <td className="py-3.5 px-3 font-bold">{row.parameter}</td>
                    <td className="py-3.5 px-3 text-xs font-mono text-muted-foreground">{row.standard}</td>
                    <td className="py-3.5 px-3 text-xs font-semibold">{row.limitLabel}</td>
                    <td className="py-3.5 px-3 text-center font-mono">{row.min}</td>
                    <td className="py-3.5 px-3 text-center font-mono font-extrabold text-primary">
                      {row.avg} {row.unit}
                    </td>
                    <td className="py-3.5 px-3 text-center font-mono">{row.max}</td>
                    <td className="py-3.5 px-3 text-right">
                      {row.compliant ? (
                        <Badge variant="success">ĐẠT CHUẨN QCVN</Badge>
                      ) : (
                        <Badge variant="destructive">
                          <AlertTriangle className="h-3 w-3" /> VƯỢT NGƯỠNG
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* ControlAuditLog Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-primary" />
            Nhật ký Sự kiện &amp; Thao tác SOE ({logs.length} bản ghi gần nhất)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b uppercase text-muted-foreground">
                  <th className="py-3 px-3">Thời gian</th>
                  <th className="py-3 px-3">Nguồn</th>
                  <th className="py-3 px-3">Mức độ</th>
                  <th className="py-3 px-3">Người / Hệ thống</th>
                  <th className="py-3 px-3">Lệnh thực thi</th>
                  <th className="py-3 px-3">Thiết bị</th>
                  <th className="py-3 px-3">Thông số mới</th>
                  <th className="py-3 px-3">SHA-256 Seal</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-muted/40">
                    <td suppressHydrationWarning className="py-2.5 px-3 font-mono whitespace-nowrap">
                      {new Date(l.createdAt).toLocaleString("vi-VN")}
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge variant="outline" className="text-[10px] font-mono">
                        {l.source}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge
                        variant={
                          l.severity === "CRITICAL"
                            ? "destructive"
                            : l.severity === "WARN"
                            ? "warning"
                            : "secondary"
                        }
                        className="text-[10px]"
                      >
                        {l.severity}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3">
                      {l.actorEmail || "SYSTEM"} ({l.actorRole || "OT"})
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-primary">{l.action}</td>
                    <td className="py-2.5 px-3 font-mono">{l.targetDeviceCode || "—"}</td>
                    <td className="py-2.5 px-3 font-mono text-muted-foreground max-w-xs truncate">
                      {l.newStateJson || "—"}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-emerald-500 whitespace-nowrap">
                      {l.currentHash ? `#${l.currentHash.slice(0, 12)}…` : "LEGACY"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <ExecutiveReportModal
        open={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        esg={esg}
        logs={logs}
        envLedger={envLedger}
        latestHandover={latestHandover}
      />
    </div>
  );
}
