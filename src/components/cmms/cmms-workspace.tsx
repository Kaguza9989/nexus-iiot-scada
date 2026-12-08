"use client";

import * as React from "react";
import { Wrench, Plus, ArrowRight, CheckCircle2, X, Loader2, Package, AlertTriangle } from "lucide-react";
import { formatVnd } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
  sparePartSku?: string | null;
  sparePartQty?: number;
  materialCostVnd?: number;
  priority: string;
  status: string;
  assigneeName: string;
  source: string;
  createdAt: string | Date;
}

interface SparePartItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  compatibleDevice: string;
  stockQty: number;
  minStock: number;
  unit: string;
  unitCostVnd: number;
  location: string;
}

export function CmmsWorkspaceClient({
  initialOrders,
  initialParts,
  canControl,
}: {
  initialOrders: WorkOrderItem[];
  initialParts: SparePartItem[];
  canControl: boolean;
}) {
  const { toast } = useToast();
  const [orders, setOrders] = React.useState(initialOrders);
  const [parts, setParts] = React.useState(initialParts);

  React.useEffect(() => {
    setOrders(initialOrders);
  }, [initialOrders]);

  React.useEffect(() => {
    setParts(initialParts);
  }, [initialParts]);
  const [activeTab, setActiveTab] = React.useState<"KANBAN" | "INVENTORY">("KANBAN");
  const [modalOpen, setModalOpen] = React.useState(false);

  const [deviceCode, setDeviceCode] = React.useState("MTR-01");
  const [title, setTitle] = React.useState("");
  const [rootCause, setRootCause] = React.useState("");
  const [sparePartSku, setSparePartSku] = React.useState(initialParts[0]?.sku ?? "");
  const [sparePartQty, setSparePartQty] = React.useState(1);
  const [spareParts, setSpareParts] = React.useState("Kiểm tra & cân chỉnh cơ điện");
  const [priority, setPriority] = React.useState("HIGH");
  const [assigneeName, setAssigneeName] = React.useState("KTV. Phạm Minh Tuấn");
  const [saving, setSaving] = React.useState(false);

  const lowStockCount = parts.filter((p) => p.stockQty <= p.minStock).length;
  const totalInventoryVnd = parts.reduce((sum, p) => sum + p.stockQty * p.unitCostVnd, 0);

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
          sparePartSku: sparePartSku || null,
          sparePartQty: Number(sparePartQty) || 1,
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
      toast("Vai trò hiện tại không có quyền cập nhật phiếu bảo trì.", "warning");
      return;
    }
    const res = await fetch(`/api/cmms/work-orders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const json = (await res.json()) as {
      workOrder?: WorkOrderItem;
      updatedPart?: SparePartItem | null;
      error?: string;
    };
    if (!res.ok || !json.workOrder) {
      toast(json.error || "Lỗi cập nhật trạng thái.", "warning");
      return;
    }
    setOrders((prev) => prev.map((o) => (o.id === id ? json.workOrder! : o)));
    if (json.updatedPart) {
      setParts((prev) =>
        prev.map((p) => (p.id === json.updatedPart!.id ? json.updatedPart! : p))
      );
      toast(
        `Nghiệm thu ${json.workOrder.ticketCode}: Đã xuất kho ${json.updatedPart.sku} (Tồn còn ${json.updatedPart.stockQty} ${json.updatedPart.unit})`,
        "success"
      );
    } else {
      toast(`Đã chuyển phiếu ${json.workOrder.ticketCode} sang ${status}`, "success");
    }
  }

  async function handleRestock(part: SparePartItem, deltaQty = 5) {
    if (!canControl) {
      toast("Vai trò hiện tại không có quyền nhập kho phụ tùng.", "warning");
      return;
    }
    const res = await fetch("/api/cmms/parts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: part.id, deltaQty }),
    });
    const json = (await res.json()) as { part?: SparePartItem; error?: string };
    if (!res.ok || !json.part) {
      toast(json.error || "Không thể nhập kho.", "warning");
      return;
    }
    setParts((prev) => prev.map((p) => (p.id === json.part!.id ? json.part! : p)));
    toast(`Đã nhập thêm +${deltaQty} ${part.unit} cho ${part.sku}`, "success");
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

      {/* V4.0 Tab Switcher: Kanban vs Spare Parts Inventory */}
      <div className="flex items-center gap-2 flex-wrap border-b pb-3">
        <Button
          size="sm"
          variant={activeTab === "KANBAN" ? "default" : "outline"}
          onClick={() => setActiveTab("KANBAN")}
        >
          <Wrench className="h-4 w-4" />
          Bảng Kanban Phiếu Bảo Trì ({orders.length})
        </Button>
        <Button
          size="sm"
          variant={activeTab === "INVENTORY" ? "default" : "outline"}
          onClick={() => setActiveTab("INVENTORY")}
        >
          <Package className="h-4 w-4" />
          Kho Phụ Tùng Bảo Trì ({parts.length})
          {lowStockCount > 0 && (
            <Badge variant="destructive" className="ml-1 text-[9px] px-1.5">
              {lowStockCount} Dưới Min
            </Badge>
          )}
        </Button>
      </div>

      {/* 3-Column Maintenance Kanban */}
      {activeTab === "KANBAN" && (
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
                        {(wo.materialCostVnd ?? 0) > 0 && (
                          <p className="text-emerald-500 font-semibold">
                            <strong>Chi phí vật tư xuất kho:</strong> {formatVnd(wo.materialCostVnd!)}
                          </p>
                        )}
                      </div>

                      <div className="pt-2 border-t flex items-center justify-between gap-2">
                        <span suppressHydrationWarning className="text-[10px] font-mono text-muted-foreground">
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
      )}

      {/* V4.0 Spare Parts Inventory Tab */}
      {activeTab === "INVENTORY" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card>
              <CardContent className="p-4">
                <span className="text-xs text-muted-foreground font-semibold">Tổng Mã Phụ Tùng (SKU)</span>
                <p className="text-2xl font-extrabold font-mono mt-1">{parts.length}</p>
              </CardContent>
            </Card>
            <Card className={lowStockCount > 0 ? "border-rose-500/50 bg-rose-500/5" : ""}>
              <CardContent className="p-4">
                <span className="text-xs text-muted-foreground font-semibold">Cảnh báo Tồn dưới Min Stock</span>
                <p className={`text-2xl font-extrabold font-mono mt-1 ${lowStockCount > 0 ? "text-rose-500" : "text-emerald-500"}`}>
                  {lowStockCount} SKU
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <span className="text-xs text-muted-foreground font-semibold">Tổng Giá trị Tồn Kho</span>
                <p className="text-2xl font-extrabold font-mono text-primary mt-1">
                  {formatVnd(totalInventoryVnd)}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-5 w-5 text-cyan-500" />
                Danh mục Phụ tùng Cơ điện &amp; Tự động hóa (Liên kết CMMS)
              </CardTitle>
              <CardDescription>
                Tự động trừ tồn kho và hạch toán chi phí vật tư ngay khi nghiệm thu hoàn tất Phiếu bảo trì.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b uppercase text-muted-foreground">
                      <th className="py-3 px-3">Mã SKU</th>
                      <th className="py-3 px-3">Tên Phụ tùng / Vật tư</th>
                      <th className="py-3 px-3">Thiết bị</th>
                      <th className="py-3 px-3 text-center">Tồn kho / Min</th>
                      <th className="py-3 px-3 text-right">Đơn giá</th>
                      <th className="py-3 px-3">Vị trí Kho</th>
                      <th className="py-3 px-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {parts.map((p) => {
                      const isLow = p.stockQty <= p.minStock;
                      return (
                        <tr key={p.id} className={`hover:bg-muted/40 ${isLow ? "bg-rose-500/5" : ""}`}>
                          <td className="py-3 px-3 font-mono font-bold text-primary">{p.sku}</td>
                          <td className="py-3 px-3">
                            <p className="font-bold">{p.name}</p>
                            <p className="text-[11px] text-muted-foreground">{p.category}</p>
                          </td>
                          <td className="py-3 px-3 font-mono">{p.compatibleDevice}</td>
                          <td className="py-3 px-3 text-center">
                            <div className="inline-flex items-center gap-1.5 font-mono">
                              <strong className={isLow ? "text-rose-500 text-sm" : "text-emerald-500 text-sm"}>
                                {p.stockQty}
                              </strong>
                              <span className="text-muted-foreground">/ {p.minStock} {p.unit}</span>
                              {isLow && (
                                <Badge variant="destructive" className="text-[9px]">
                                  <AlertTriangle className="h-2.5 w-2.5 mr-0.5" /> DƯỚI MIN
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono">{formatVnd(p.unitCostVnd)}</td>
                          <td className="py-3 px-3 text-muted-foreground">{p.location}</td>
                          <td className="py-3 px-3 text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={!canControl}
                              onClick={() => void handleRestock(p, 5)}
                            >
                              +5 Nhập kho
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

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
                  <label className="text-xs font-bold uppercase text-muted-foreground">Số lượng xuất kho</label>
                  <Input
                    type="number"
                    min={1}
                    max={20}
                    value={sparePartQty}
                    onChange={(e) => setSparePartQty(Number(e.target.value))}
                    className="mt-1"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold uppercase text-muted-foreground">
                  Chọn Phụ tùng từ Kho (Tự động trừ tồn khi nghiệm thu)
                </label>
                <Select
                  value={sparePartSku}
                  onChange={(e) => setSparePartSku(e.target.value)}
                  className="mt-1"
                >
                  <option value="">-- Không xuất vật tư kho --</option>
                  {parts.map((p) => (
                    <option key={p.id} value={p.sku}>
                      {p.sku} — {p.name} (Tồn: {p.stockQty} {p.unit})
                    </option>
                  ))}
                </Select>
              </div>
              {!sparePartSku && (
                <div>
                  <label className="text-xs font-bold uppercase text-muted-foreground">Ghi chú vật tư</label>
                  <Input
                    value={spareParts}
                    onChange={(e) => setSpareParts(e.target.value)}
                    className="mt-1"
                  />
                </div>
              )}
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
