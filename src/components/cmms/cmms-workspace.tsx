"use client";

import * as React from "react";
import { Wrench, Plus, ArrowRight, CheckCircle2, X, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/providers";

interface WorkOrderItem {
  id: string;
  ticketCode: string;
  deviceCode: string;
  title: string;
  rootCause: string;
  spareParts: string;
  priority: string;
  status: string;
  assigneeName: string;
  source: string;
  createdAt: string | Date;
}

export function CmmsWorkspaceClient({
  initialOrders,
  canControl,
}: {
  initialOrders: WorkOrderItem[];
  canControl: boolean;
}) {
  const { toast } = useToast();
  const [orders, setOrders] = React.useState(initialOrders);
  const [modalOpen, setModalOpen] = React.useState(false);

  const [deviceCode, setDeviceCode] = React.useState("MTR-01");
  const [title, setTitle] = React.useState("");
  const [rootCause, setRootCause] = React.useState("");
  const [spareParts, setSpareParts] = React.useState("Vòng bi SKF 6308, Mỡ chịu nhiệt");
  const [priority, setPriority] = React.useState("HIGH");
  const [assigneeName, setAssigneeName] = React.useState("KTV. Phạm Minh Tuấn");
  const [saving, setSaving] = React.useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/cmms/work-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceCode,
          title,
          rootCause,
          spareParts,
          priority,
          assigneeName,
          source: "MANUAL",
        }),
      });
      const json = (await res.json()) as { workOrder?: WorkOrderItem; error?: string };
      if (!res.ok || !json.workOrder) {
        toast(json.error || "Không thể tạo phiếu bảo trì.", "warning");
        return;
      }
      setOrders((prev) => [json.workOrder!, ...prev]);
      setModalOpen(false);
      setTitle("");
      setRootCause("");
      toast(`Đã phát hành phiếu ${json.workOrder.ticketCode}!`, "success");
    } finally {
      setSaving(false);
    }
  }

  async function moveStatus(id: string, status: "PENDING" | "IN_PROGRESS" | "COMPLETED") {
    if (!canControl) {
      toast("Tài khoản VIEWER không được cập nhật phiếu bảo trì.", "warning");
      return;
    }
    const res = await fetch(`/api/cmms/work-orders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const json = (await res.json()) as { workOrder?: WorkOrderItem; error?: string };
    if (!res.ok || !json.workOrder) {
      toast(json.error || "Lỗi cập nhật trạng thái.", "warning");
      return;
    }
    setOrders((prev) => prev.map((o) => (o.id === id ? json.workOrder! : o)));
    toast(`Đã chuyển phiếu ${json.workOrder.ticketCode} sang ${status}`, "success");
  }

  const columns: Array<{ key: "PENDING" | "IN_PROGRESS" | "COMPLETED"; label: string }> = [
    { key: "PENDING", label: "Chờ xử lý" },
    { key: "IN_PROGRESS", label: "Đang sửa chữa" },
    { key: "COMPLETED", label: "Hoàn tất nghiệm thu" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Badge variant="default" className="mb-1">
            CMMS Maintenance Work Orders • VSIP-02
          </Badge>
          <h1 className="text-2xl sm:text-3xl font-extrabold">
            Quản lý Phiếu Bảo Trì Thiết Bị (CMMS)
          </h1>
          <p className="text-sm text-muted-foreground">
            Tự động sinh phiếu khi có Auto-Interlock hoặc tạo thủ công từ cảnh báo AI Dự đoán vòng bi.
          </p>
        </div>

        <Button disabled={!canControl} onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Tạo Phiếu Bảo Trì Mới
        </Button>
      </div>

      {/* 3-Column Maintenance Kanban */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {columns.map((col) => {
          const list = orders.filter((o) => o.status === col.key);
          return (
            <Card key={col.key} className="bg-muted/20">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm uppercase tracking-wider">{col.label}</CardTitle>
                  <Badge variant="secondary">{list.length}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {list.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic py-6 text-center">
                    Chưa có phiếu nào trong cột này
                  </p>
                ) : (
                  list.map((wo) => (
                    <div key={wo.id} className="rounded-xl border bg-card p-4 space-y-2.5 shadow-xs">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-mono text-xs font-extrabold text-primary">
                          {wo.ticketCode} • {wo.deviceCode}
                        </span>
                        <div className="flex items-center gap-1">
                          <Badge
                            variant={
                              wo.priority === "URGENT"
                                ? "destructive"
                                : wo.priority === "HIGH"
                                ? "warning"
                                : "secondary"
                            }
                            className="text-[10px]"
                          >
                            {wo.priority}
                          </Badge>
                          {wo.source !== "MANUAL" && (
                            <Badge variant="outline" className="text-[9px]">
                              {wo.source}
                            </Badge>
                          )}
                        </div>
                      </div>

                      <h4 className="font-bold text-sm leading-snug">{wo.title}</h4>
                      <p className="text-xs text-muted-foreground">{wo.rootCause}</p>

                      <div className="text-[11px] rounded-lg bg-muted/40 p-2 space-y-0.5">
                        <p>
                          <strong>Kỹ thuật viên:</strong> {wo.assigneeName}
                        </p>
                        <p>
                          <strong>Linh kiện:</strong> {wo.spareParts}
                        </p>
                      </div>

                      <div className="pt-2 border-t flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono text-muted-foreground">
                          {new Date(wo.createdAt).toLocaleString("vi-VN")}
                        </span>
                        {col.key === "PENDING" && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!canControl}
                            onClick={() => void moveStatus(wo.id, "IN_PROGRESS")}
                          >
                            Nhận xử lý <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {col.key === "IN_PROGRESS" && (
                          <Button
                            size="sm"
                            disabled={!canControl}
                            onClick={() => void moveStatus(wo.id, "COMPLETED")}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Nghiệm thu
                          </Button>
                        )}
                        {col.key === "COMPLETED" && (
                          <span className="text-xs font-bold text-emerald-500 flex items-center gap-1">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Đã hoàn tất
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Create Work Order Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <Wrench className="h-5 w-5 text-primary" />
                Tạo Phiếu Công Tác Bảo Trì (CMMS)
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreate(e)} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold uppercase text-muted-foreground">Thiết bị</label>
                  <Select value={deviceCode} onChange={(e) => setDeviceCode(e.target.value)} className="mt-1">
                    <option value="MTR-01">MTR-01 (Động cơ)</option>
                    <option value="PMP-01">PMP-01 (Bơm &amp; Bồn)</option>
                    <option value="VLV-01">VLV-01 (Van điện từ)</option>
                    <option value="FAN-01">FAN-01 (Quạt hút)</option>
                    <option value="ENV-COLD">ENV-COLD (Kho lạnh)</option>
                    <option value="ENV-GAS">ENV-GAS (Cảm biến khí)</option>
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-bold uppercase text-muted-foreground">Mức ưu tiên</label>
                  <Select value={priority} onChange={(e) => setPriority(e.target.value)} className="mt-1">
                    <option value="URGENT">KHẨN CẤP (URGENT)</option>
                    <option value="HIGH">CAO (HIGH)</option>
                    <option value="MEDIUM">TRUNG BÌNH</option>
                    <option value="LOW">THẤP</option>
                  </Select>
                </div>
              </div>
              <div>
                <label className="text-xs font-bold uppercase text-muted-foreground">Nội dung công việc</label>
                <Input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="VD: Thay vòng bi SKF 6308 & cân chỉnh khớp nối..."
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold uppercase text-muted-foreground">Nguyên nhân / Dấu hiệu</label>
                <Input
                  required
                  value={rootCause}
                  onChange={(e) => setRootCause(e.target.value)}
                  placeholder="VD: Độ rung trục tăng vượt 6.5 mm/s..."
                  className="mt-1"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold uppercase text-muted-foreground">Kỹ thuật viên</label>
                  <Input
                    required
                    value={assigneeName}
                    onChange={(e) => setAssigneeName(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase text-muted-foreground">Linh kiện thay thế</label>
                  <Input
                    value={spareParts}
                    onChange={(e) => setSpareParts(e.target.value)}
                    className="mt-1"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Hủy
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Phát hành Phiếu Bảo Trì
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
