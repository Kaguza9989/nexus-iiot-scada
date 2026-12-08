"use client";

import * as React from "react";
import { BellRing, Plus, Trash2, CheckCircle2, ShieldAlert, Loader2, Zap } from "lucide-react";
import { ACTION_LABELS, METRIC_LABELS } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/providers";

interface RuleRow {
  id: string;
  name: string;
  description: string | null;
  enabled: boolean;
  sourceDeviceCode: string;
  metricKey: string;
  operator: string;
  threshold: number;
  targetDeviceCode: string;
  targetAction: string;
  severity: string;
  triggerCount: number;
}

interface AlarmRow {
  id: string;
  deviceCode: string;
  zone: string;
  severity: string;
  title: string;
  message: string;
  autoActionTaken: string | null;
  status: string;
  createdAt: string | Date;
}

export function RulesAlarmsClient({
  initialRules,
  initialAlarms,
  canEdit,
}: {
  initialRules: RuleRow[];
  initialAlarms: AlarmRow[];
  canEdit: boolean;
}) {
  const { toast } = useToast();
  const [rules, setRules] = React.useState(initialRules);
  const [alarms, setAlarms] = React.useState(initialAlarms);

  const [name, setName] = React.useState("");
  const [sourceDeviceCode, setSourceDeviceCode] = React.useState("MTR-01");
  const [metricKey, setMetricKey] = React.useState("temperatureC");
  const [operator, setOperator] = React.useState(">");
  const [threshold, setThreshold] = React.useState(88);
  const [targetDeviceCode, setTargetDeviceCode] = React.useState("VLV-01");
  const [targetAction, setTargetAction] = React.useState("OPEN_VALVE_100");
  const [saving, setSaving] = React.useState(false);

  async function handleCreateRule(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          sourceDeviceCode,
          metricKey,
          operator,
          threshold: Number(threshold),
          targetDeviceCode,
          targetAction,
          severity: "CRITICAL",
          cooldownSec: 15,
        }),
      });
      const json = (await res.json()) as { rule?: RuleRow; error?: string };
      if (!res.ok || !json.rule) {
        toast(json.error || "Không thể tạo luật tự động hóa.", "warning");
        return;
      }
      setRules((prev) => [json.rule!, ...prev]);
      setName("");
      toast("Đã nạp luật tự động hóa mới vào Edge Engine!", "success");
    } finally {
      setSaving(false);
    }
  }

  async function toggleRule(rule: RuleRow) {
    const res = await fetch(`/api/rules/${rule.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: !rule.enabled }),
    });
    if (!res.ok) {
      const json = (await res.json()) as { error?: string };
      toast(json.error || "Không có quyền thay đổi luật.", "warning");
      return;
    }
    setRules((prev) =>
      prev.map((r) => (r.id === rule.id ? { ...r, enabled: !rule.enabled } : r))
    );
    toast(`${!rule.enabled ? "Đã bật" : "Đã tắt"} luật "${rule.name}"`, "info");
  }

  async function deleteRule(id: string) {
    const res = await fetch(`/api/rules/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const json = (await res.json()) as { error?: string };
      toast(json.error || "Không thể xóa luật.", "warning");
      return;
    }
    setRules((prev) => prev.filter((r) => r.id !== id));
    toast("Đã xóa luật tự động hóa.", "info");
  }

  async function updateAlarm(id: string, status: "ACKNOWLEDGED" | "RESOLVED") {
    const res = await fetch(`/api/alarms/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      const json = (await res.json()) as { error?: string };
      toast(json.error || "Không thể cập nhật cảnh báo.", "warning");
      return;
    }
    setAlarms((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
    toast(`Đã chuyển trạng thái cảnh báo sang ${status}`, "success");
  }

  return (
    <div className="space-y-6">
      <div>
        <Badge variant="default" className="mb-1">
          No-Code Automation &amp; Alarm Engine
        </Badge>
        <h1 className="text-2xl font-extrabold">
          Quản lý Cảnh báo &amp; Luật Tự động hóa (IF-THEN)
        </h1>
        <p className="text-sm text-muted-foreground">
          Kỹ sư tự thiết lập ngưỡng khóa liên động không cần sửa code — Edge Engine đánh giá mỗi 1 giây.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Create Rule Builder */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5 text-amber-500" />
              Tạo Luật Tự động hóa Mới
            </CardTitle>
            <CardDescription>
              Ví dụ: NẾU MTR-01.Nhiệt độ &gt; 88°C THÌ Mở Van làm mát 100%
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreateRule(e)} className="space-y-3">
              <div>
                <label className="text-xs font-bold uppercase text-muted-foreground">Tên luật</label>
                <Input
                  required
                  disabled={!canEdit}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="VD: Mở Van khẩn cấp khi áp suất cao"
                  className="mt-1"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-bold uppercase text-muted-foreground">Nếu Thiết bị</label>
                  <Select
                    disabled={!canEdit}
                    value={sourceDeviceCode}
                    onChange={(e) => setSourceDeviceCode(e.target.value)}
                    className="mt-1"
                  >
                    <option value="MTR-01">MTR-01 (Động cơ)</option>
                    <option value="PMP-01">PMP-01 (Bơm &amp; Bồn)</option>
                    <option value="ENV-PM25">ENV-PM25 (Bụi mịn)</option>
                    <option value="ENV-GAS">ENV-GAS (Khí CO/NH3)</option>
                    <option value="ENV-WW">ENV-WW (Nước thải)</option>
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-bold uppercase text-muted-foreground">Chỉ số đo</label>
                  <Select
                    disabled={!canEdit}
                    value={metricKey}
                    onChange={(e) => setMetricKey(e.target.value)}
                    className="mt-1"
                  >
                    {Object.entries(METRIC_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-bold uppercase text-muted-foreground">Toán tử</label>
                  <Select
                    disabled={!canEdit}
                    value={operator}
                    onChange={(e) => setOperator(e.target.value)}
                    className="mt-1"
                  >
                    <option value=">">&gt; (Lớn hơn)</option>
                    <option value=">=">&gt;= (Lớn hơn hoặc bằng)</option>
                    <option value="<">&lt; (Nhỏ hơn)</option>
                    <option value="<=">&lt;= (Nhỏ hơn hoặc bằng)</option>
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-bold uppercase text-muted-foreground">Ngưỡng kích hoạt</label>
                  <Input
                    type="number"
                    step="0.1"
                    disabled={!canEdit}
                    value={threshold}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                    className="mt-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-bold uppercase text-muted-foreground">Thiết bị nhận lệnh</label>
                  <Select
                    disabled={!canEdit}
                    value={targetDeviceCode}
                    onChange={(e) => setTargetDeviceCode(e.target.value)}
                    className="mt-1"
                  >
                    <option value="VLV-01">VLV-01 (Van làm mát)</option>
                    <option value="MTR-01">MTR-01 (Động cơ)</option>
                    <option value="FAN-01">FAN-01 (Quạt hút)</option>
                    <option value="PMP-01">PMP-01 (Bơm)</option>
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-bold uppercase text-muted-foreground">Hành động</label>
                  <Select
                    disabled={!canEdit}
                    value={targetAction}
                    onChange={(e) => setTargetAction(e.target.value)}
                    className="mt-1"
                  >
                    {Object.entries(ACTION_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <Button type="submit" disabled={!canEdit || saving} className="w-full">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Lưu &amp; Kích hoạt Luật
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Rules List */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Danh sách Luật Đang Cài đặt ({rules.length})</CardTitle>
            <CardDescription>
              Lưu trong Prisma Database và nạp nóng vào vòng lặp Edge Engine
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {rules.map((r) => (
              <div key={r.id} className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm">{r.name}</span>
                    <Badge variant={r.enabled ? "success" : "secondary"} className="text-[10px]">
                      {r.enabled ? "Đang bật" : "Tạm tắt"}
                    </Badge>
                    <span className="text-[11px] font-mono text-muted-foreground">
                      Đã kích hoạt: {r.triggerCount} lần
                    </span>
                  </div>
                  <p className="text-xs font-mono text-primary">
                    NẾU {r.sourceDeviceCode}.{r.metricKey} {r.operator} {r.threshold} →{" "}
                    {ACTION_LABELS[r.targetAction] || r.targetAction} ({r.targetDeviceCode})
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!canEdit}
                    onClick={() => void toggleRule(r)}
                  >
                    {r.enabled ? "Tắt" : "Bật"}
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={!canEdit}
                    onClick={() => void deleteRule(r.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Alarm Events */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BellRing className="h-5 w-5 text-rose-500" />
            Lịch sử Cảnh báo Sự cố &amp; Khóa Liên động ({alarms.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b uppercase text-muted-foreground">
                  <th className="py-3 px-3">Thời gian</th>
                  <th className="py-3 px-3">Mức độ</th>
                  <th className="py-3 px-3">Thiết bị</th>
                  <th className="py-3 px-3">Nội dung &amp; Hành động tự động</th>
                  <th className="py-3 px-3 text-center">Trạng thái</th>
                  <th className="py-3 px-3 text-right">Xử lý</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {alarms.map((a) => (
                  <tr key={a.id} className="hover:bg-muted/40">
                    <td className="py-3 px-3 font-mono whitespace-nowrap">
                      {new Date(a.createdAt).toLocaleString("vi-VN")}
                    </td>
                    <td className="py-3 px-3">
                      <Badge variant={a.severity === "CRITICAL" ? "destructive" : a.severity === "WARNING" ? "warning" : "secondary"}>
                        <ShieldAlert className="h-3 w-3" /> {a.severity}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold">{a.deviceCode}</td>
                    <td className="py-3 px-3">
                      <p className="font-bold text-sm">{a.title}</p>
                      <p className="text-muted-foreground">{a.message}</p>
                      {a.autoActionTaken && (
                        <p className="text-cyan-500 font-semibold mt-0.5">⚡ {a.autoActionTaken}</p>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <Badge variant={a.status === "RESOLVED" ? "success" : a.status === "ACKNOWLEDGED" ? "warning" : "destructive"}>
                        {a.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-right space-x-1.5 whitespace-nowrap">
                      {a.status === "ACTIVE" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!canEdit}
                          onClick={() => void updateAlarm(a.id, "ACKNOWLEDGED")}
                        >
                          Xác nhận
                        </Button>
                      )}
                      {a.status !== "RESOLVED" && (
                        <Button
                          size="sm"
                          disabled={!canEdit}
                          onClick={() => void updateAlarm(a.id, "RESOLVED")}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Đóng
                        </Button>
                      )}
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
