"use client";

import * as React from "react";
import {
  X,
  Clock,
  CheckCircle2,
  ClipboardCheck,
  Zap,
  FlaskConical,
  BellRing,
  Lock,
  Loader2,
  Send,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/providers";

interface HandoverRecord {
  id: string;
  shiftCode: string;
  shiftName: string;
  supervisorName: string;
  supervisorEmail: string;
  nextEngineerName: string;
  totalKwh: number;
  batchesCompleted: number;
  activeAlarmsCount: number;
  lotoDevicesCount: number;
  handoverNotes: string;
  safetyChecklist: string;
  signedAt: string;
}

interface HandoverResponse {
  currentShift: {
    shiftCode: string;
    shiftName: string;
    timeRange: string;
  };
  liveSummary: {
    totalKwh: number;
    batchesCompleted: number;
    activeAlarmsCount: number;
    lotoDevicesCount: number;
    lotoDeviceCodes: string[];
    shiftAvailabilityPct: number;
  };
  handovers: HandoverRecord[];
}

const DEFAULT_CHECKLIST = [
  "Kiểm tra áp suất Bồn thanh trùng & Van an toàn Zone A",
  "Xác nhận trạng thái khóa LOTO và nhân sự bảo trì hiện trường",
  "Kiểm tra hệ số công suất Cos φ > 0.90 & thông số Kho lạnh -18.6°C",
  "Đối chiếu thông số xả thải QCVN 40:2011/BTNMT (Cột A)",
];

export function ShiftHandoverDrawer({
  open,
  onClose,
  canOperate,
}: {
  open: boolean;
  onClose: () => void;
  canOperate: boolean;
}) {
  const { toast } = useToast();
  const [data, setData] = React.useState<HandoverResponse | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const [nextEngineerName, setNextEngineerName] = React.useState("KS. Nguyễn Hoàng Nam");
  const [handoverNotes, setHandoverNotes] = React.useState("");
  const [checkedItems, setCheckedItems] = React.useState<string[]>(DEFAULT_CHECKLIST.slice(0, 3));

  const fetchData = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/shifts/handover");
      if (res.ok) {
        const json = (await res.json()) as HandoverResponse;
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (open) {
      void fetchData();
    }
  }, [open, fetchData]);

  function toggleChecklist(item: string) {
    setCheckedItems((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  }

  async function handleSignHandover(e: React.FormEvent) {
    e.preventDefault();
    if (!canOperate) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/shifts/handover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nextEngineerName,
          handoverNotes,
          safetyChecklist: checkedItems,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Không thể ký biên bản bàn giao ca.", "warning");
        return;
      }
      toast("Đã ký xác nhận Biên bản Bàn giao Ca trực Điện tử & lưu Nhật ký SOE!", "success");
      setHandoverNotes("");
      await fetchData();
    } finally {
      setSubmitting(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex justify-end bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-2xl bg-card border-l h-full flex flex-col shadow-2xl">
        <div className="p-5 border-b flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-cyan-500/15 text-cyan-500 flex items-center justify-center">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-extrabold text-lg">Quản lý Ca trực &amp; Bàn giao Điện tử (3 Ca)</h2>
              <p className="text-xs text-muted-foreground">
                {data?.currentShift.shiftName || "Đang tải thông tin ca trực..."} • Nhà máy VSIP-02
              </p>
            </div>
          </div>
          <Button size="icon" variant="ghost" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loading && !data ? (
            <div className="py-12 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Đang tổng hợp số liệu vận hành trong ca...
            </div>
          ) : data ? (
            <>
              {/* Live Shift KPI Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border p-3 bg-muted/30">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-semibold">
                    <FlaskConical className="h-3.5 w-3.5 text-emerald-500" />
                    Mẻ hoàn tất (8h)
                  </div>
                  <p className="text-xl font-extrabold mt-1 tabular-nums">
                    {data.liveSummary.batchesCompleted}
                  </p>
                </div>
                <div className="rounded-xl border p-3 bg-muted/30">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-semibold">
                    <Zap className="h-3.5 w-3.5 text-amber-500" />
                    Điện năng lũy kế
                  </div>
                  <p className="text-xl font-extrabold mt-1 tabular-nums">
                    {data.liveSummary.totalKwh} <span className="text-xs font-normal">kWh</span>
                  </p>
                </div>
                <div className="rounded-xl border p-3 bg-muted/30">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-semibold">
                    <BellRing className="h-3.5 w-3.5 text-rose-500" />
                    Cảnh báo mở
                  </div>
                  <p className="text-xl font-extrabold mt-1 tabular-nums">
                    {data.liveSummary.activeAlarmsCount}
                  </p>
                </div>
                <div className="rounded-xl border p-3 bg-muted/30">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-semibold">
                    <Lock className="h-3.5 w-3.5 text-amber-500" />
                    Thiết bị LOTO
                  </div>
                  <p className="text-xl font-extrabold mt-1 tabular-nums">
                    {data.liveSummary.lotoDevicesCount}
                  </p>
                </div>
              </div>

              {/* Handover Sign-Off Form */}
              <form onSubmit={(e) => void handleSignHandover(e)} className="rounded-2xl border p-4 space-y-4 bg-muted/20">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-sm flex items-center gap-2">
                    <ClipboardCheck className="h-4 w-4 text-primary" />
                    Ký Xác nhận Giao Ca Điện tử ({data.currentShift.shiftName})
                  </h3>
                  <Badge variant="default" className="text-[10px]">
                    Availability Ca: {data.liveSummary.shiftAvailabilityPct}%
                  </Badge>
                </div>

                <div>
                  <label className="text-xs font-bold uppercase text-muted-foreground">
                    Kỹ sư / Trưởng ca Tiếp nhận
                  </label>
                  <Input
                    required
                    value={nextEngineerName}
                    onChange={(e) => setNextEngineerName(e.target.value)}
                    disabled={!canOperate}
                    placeholder="VD: KS. Nguyễn Hoàng Nam"
                    className="mt-1"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase text-muted-foreground">
                    Checklist An toàn Vận hành trước Giao ca
                  </label>
                  <div className="space-y-1.5">
                    {DEFAULT_CHECKLIST.map((item) => {
                      const checked = checkedItems.includes(item);
                      return (
                        <label
                          key={item}
                          className="flex items-center gap-2.5 text-xs rounded-lg border bg-background px-3 py-2 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={!canOperate}
                            onChange={() => toggleChecklist(item)}
                            className="accent-cyan-500"
                          />
                          <span>{item}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold uppercase text-muted-foreground">
                    Nội dung Bàn giao Kỹ thuật &amp; Lưu ý Ca sau
                  </label>
                  <textarea
                    required
                    rows={3}
                    disabled={!canOperate}
                    value={handoverNotes}
                    onChange={(e) => setHandoverNotes(e.target.value)}
                    placeholder="Ghi rõ tình trạng dây chuyền Zone A, lưu ý bảo trì, lô sản xuất dở dang hoặc thiết bị đang treo thẻ LOTO..."
                    className="mt-1 w-full rounded-xl border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <Button type="submit" disabled={!canOperate || submitting} className="w-full font-bold">
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  {canOperate
                    ? "Ký & Lưu Biên bản Bàn giao Ca trực"
                    : "Tài khoản VIEWER không có quyền ký bàn giao ca"}
                </Button>
              </form>

              {/* Historical Signed Shift Handovers */}
              <div className="space-y-3">
                <h3 className="font-bold text-sm">Lịch sử Biên bản Bàn giao Ca đã ký ({data.handovers.length})</h3>
                <div className="space-y-2.5">
                  {data.handovers.map((h) => (
                    <div key={h.id} className="rounded-xl border p-3.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <Badge variant="success" className="text-[10px]">
                            <CheckCircle2 className="h-3 w-3 mr-1" />
                            {h.shiftName}
                          </Badge>
                          <span className="font-bold">{h.supervisorName}</span>
                          <span className="text-muted-foreground">→ {h.nextEngineerName}</span>
                        </div>
                        <span className="font-mono text-muted-foreground">
                          {new Date(h.signedAt).toLocaleString("vi-VN")}
                        </span>
                      </div>
                      <p className="text-foreground/90 leading-relaxed">{h.handoverNotes}</p>
                      <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground font-mono">
                        <span>Điện ca: {h.totalKwh} kWh</span>
                        <span>Mẻ xong: {h.batchesCompleted}</span>
                        <span>Cảnh báo: {h.activeAlarmsCount}</span>
                        <span>LOTO: {h.lotoDevicesCount}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
