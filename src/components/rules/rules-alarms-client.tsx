"use client";

import * as React from "react";
import { BellRing, Plus, Trash2, CheckCircle2, ShieldAlert, Loader2, Zap, X } from "lucide-react";
import { ACTION_LABELS, ALARM_PRIORITY_LABELS, METRIC_LABELS } from "@/lib/utils";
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
  priorityLevel?: string;
  title: string;
  message: string;
  autoActionTaken: string | null;
  status: string;
  ackNote?: string | null;
  acknowledgedBy?: string | null;
  acknowledgedAt?: string | Date | null;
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

  React.useEffect(() => {
    setRules(initialRules);
  }, [initialRules]);

  React.useEffect(() => {
    setAlarms(initialAlarms);
  }, [initialAlarms]);
  const [alarmTab, setAlarmTab] = React.useState<"ALL" | "UNACK" | "ACK" | "CLEARED">("ALL");
  const [ackTarget, setAckTarget] = React.useState<AlarmRow | null>(null);
  const [ackNoteInput, setAckNoteInput] = React.useState("");
  const [ackBusy, setAckBusy] = React.useState(false);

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

  async function updateAlarm(id: string, status: "ACK" | "CLEARED", ackNote?: string) {
    setAckBusy(true);
    try {
      const res = await fetch(`/api/alarms/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, ackNote }),
      });
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        toast(json.error || "Không thể cập nhật cảnh báo.", "warning");
        return;
      }
      const json = (await res.json()) as { alarm?: AlarmRow };
      setAlarms((prev) =>
        prev.map((a) =>
          a.id === id
            ? {
                ...a,
                status,
                ackNote: json.alarm?.ackNote ?? ackNote ?? a.ackNote,
                acknowledgedBy: json.alarm?.acknowledgedBy ?? a.acknowledgedBy,
                acknowledgedAt: json.alarm?.acknowledgedAt ?? new Date().toISOString(),
              }
            : a
        )
      );
      setAckTarget(null);
      setAckNoteInput("");
      toast(`Đã chuyển trạng thái cảnh báo ISA-18.2 sang ${status}`, "success");
    } finally {
      setAckBusy(false);
    }
  }

  const filteredAlarms = React.useMemo(() => {
    if (alarmTab === "ALL") return alarms;
    return alarms.filter((a) => a.status === alarmTab);
  }, [alarms, alarmTab]);

  const unackCount = alarms.filter((a) => a.status === "UNACK").length;
  const ackCount = alarms.filter((a) => a.status === "ACK").length;
  const clearedCount = alarms.filter((a) => a.status === "CLEARED").length;

  return (
    <div className="space-y-6">
      <div>
        <Badge variant="default" className="mb-1">
          ISA-18.2 Alarm Lifecycle &amp; Rules Engine
        </Badge>
        <h1 className="text-2xl font-extrabold">
          Quản lý Cảnh báo (ISA-18.2) &amp; Luật Tự động hóa (IF-THEN)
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
              Lưu trong Cơ sở dữ liệu Hệ thống và nạp nóng vào vòng lặp Edge Engine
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

      {/* Alarm Events ISA-18.2 */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <BellRing className="h-5 w-5 text-rose-500" />
              Nhật ký Vòng đời Cảnh báo ISA-18.2 ({alarms.length})
            </CardTitle>
            <CardDescription>
              UNACK (Chưa xác nhận) → ACK (Đã tiếp nhận xử lý) → CLEARED (Đã giải tỏa)
            </CardDescription>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { key: "ALL", label: `Tất cả (${alarms.length})` },
                { key: "UNACK", label: `UNACK (${unackCount})` },
                { key: "ACK", label: `ACK (${ackCount})` },
                { key: "CLEARED", label: `CLEARED (${clearedCount})` },
              ] as const
            ).map((tab) => (
              <Button
                key={tab.key}
                size="sm"
                variant={alarmTab === tab.key ? "default" : "outline"}
                onClick={() => setAlarmTab(tab.key)}
                className="text-xs"
              >
                {tab.label}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b uppercase text-muted-foreground">
                  <th className="py-3 px-3">Thời gian</th>
                  <th className="py-3 px-3">Cấp ưu tiên (ISA-18.2)</th>
                  <th className="py-3 px-3">Thiết bị</th>
                  <th className="py-3 px-3">Nội dung &amp; Ghi chú Xác nhận</th>
                  <th className="py-3 px-3 text-center">Trạng thái</th>
                  <th className="py-3 px-3 text-right">Xử lý</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredAlarms.map((a) => {
                  const priority = a.priorityLevel || (a.severity === "CRITICAL" ? "HIGH_HIGH" : a.severity === "WARNING" ? "HIGH" : "LOW");
                  const isUnack = a.status === "UNACK";
                  return (
                    <tr
                      key={a.id}
                      className={`hover:bg-muted/40 ${isUnack ? "bg-rose-500/5" : ""}`}
                    >
                      <td className="py-3 px-3 font-mono whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {isUnack && (
                            <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-ping shrink-0" />
                          )}
                          <span suppressHydrationWarning>{new Date(a.createdAt).toLocaleString("vi-VN")}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 space-y-1">
                        <Badge
                          variant={
                            priority === "HIGH_HIGH"
                              ? "destructive"
                              : priority === "HIGH"
                              ? "warning"
                              : "secondary"
                          }
                        >
                          <ShieldAlert className="h-3 w-3" /> {priority}
                        </Badge>
                        <p className="text-[10px] text-muted-foreground">
                          {ALARM_PRIORITY_LABELS[priority] || a.severity}
                        </p>
                      </td>
                      <td className="py-3 px-3 font-mono font-bold">{a.deviceCode}</td>
                      <td className="py-3 px-3">
                        <p className="font-bold text-sm">{a.title}</p>
                        <p className="text-muted-foreground">{a.message}</p>
                        {a.autoActionTaken && (
                          <p className="text-cyan-500 font-semibold mt-0.5">⚡ {a.autoActionTaken}</p>
                        )}
                        {a.ackNote && (
                          <p className="text-emerald-500 mt-1 text-[11px]">
                            ✓ Ghi chú ACK: {a.ackNote} {a.acknowledgedBy ? `(${a.acknowledgedBy})` : ""}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <Badge
                          className={isUnack ? "animate-pulse" : ""}
                          variant={
                            a.status === "CLEARED"
                              ? "success"
                              : a.status === "ACK"
                              ? "warning"
                              : "destructive"
                          }
                        >
                          {a.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-right space-x-1.5 whitespace-nowrap">
                        {a.status === "UNACK" && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!canEdit}
                            onClick={() => {
                              setAckTarget(a);
                              setAckNoteInput("");
                            }}
                          >
                            Xác nhận (ACK)
                          </Button>
                        )}
                        {a.status !== "CLEARED" && (
                          <Button
                            size="sm"
                            disabled={!canEdit}
                            onClick={() => void updateAlarm(a.id, "CLEARED")}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Giải tỏa
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* ISA-18.2 Acknowledge Dialog */}
      {ackTarget && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border bg-card p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-extrabold text-base">Xác nhận Cảnh báo ISA-18.2 (ACK)</h3>
              <button
                type="button"
                onClick={() => setAckTarget(null)}
                className="p-1 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-xl border bg-muted/30 p-3 text-xs space-y-1">
              <p className="font-bold">{ackTarget.title}</p>
              <p className="text-muted-foreground">{ackTarget.message}</p>
            </div>
            <div>
              <label className="text-xs font-bold uppercase text-muted-foreground">
                Ghi chú biện pháp xử lý (Tùy chọn)
              </label>
              <Input
                value={ackNoteInput}
                onChange={(e) => setAckNoteInput(e.target.value)}
                placeholder="VD: Đã cử kỹ thuật viên kiểm tra van làm mát tại hiện trường"
                className="mt-1"
                autoFocus
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAckTarget(null)}>
                Hủy
              </Button>
              <Button
                disabled={ackBusy}
                onClick={() => void updateAlarm(ackTarget.id, "ACK", ackNoteInput)}
              >
                {ackBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Xác nhận (ACK)
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
