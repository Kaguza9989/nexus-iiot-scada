"use client";

import * as React from "react";
import { ClipboardCheck, Download, Printer, CheckCircle2, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
  actorRole: string | null;
  action: string;
  targetDeviceCode: string | null;
  newStateJson: string | null;
  source: string;
  ipAddress: string;
  severity: string;
  createdAt: string | Date;
}

export function AuditEsgClient({
  esg,
  logs,
}: {
  esg: EsgRow[];
  logs: AuditRow[];
}) {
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
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            In / Xuất PDF
          </Button>
          <a href="/api/audit/export">
            <Button>
              <Download className="h-4 w-4" />
              Xuất CSV ESG &amp; Audit
            </Button>
          </a>
        </div>
      </div>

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
                </tr>
              </thead>
              <tbody className="divide-y">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-muted/40">
                    <td className="py-2.5 px-3 font-mono whitespace-nowrap">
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
