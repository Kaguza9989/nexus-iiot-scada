"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Gauge,
  FlaskConical,
  Zap,
  Activity,
  Wrench,
  BellRing,
  ClipboardCheck,
  Cpu,
  Sliders,
  Maximize2,
  Clock,
  BrainCircuit,
  RotateCcw,
  X,
  CornerDownLeft,
  ScanEye,
  Blocks,
  ThermometerSun,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/providers";

interface PaletteItem {
  id: string;
  group: "Phân hệ" | "Thiết bị" | "Thao tác Nhanh";
  label: string;
  keywords: string;
  badge?: string;
  icon: React.ComponentType<{ className?: string }>;
  run: () => void | Promise<void>;
}

export function CommandPalette({
  open,
  onClose,
  canOperate,
  onOpenShift,
  onOpenAdvisor,
  onToggleWallboard,
}: {
  open: boolean;
  onClose: () => void;
  canOperate: boolean;
  onOpenShift: () => void;
  onOpenAdvisor: () => void;
  onToggleWallboard: () => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);

  const items: PaletteItem[] = React.useMemo(
    () => [
      {
        id: "nav-scada",
        group: "Phân hệ",
        label: "Trung tâm SCADA & Digital Twin",
        keywords: "scada pid digital twin loto heatmap",
        badge: "/scada",
        icon: Gauge,
        run: () => router.push("/scada"),
      },
      {
        id: "nav-environment",
        group: "Phân hệ",
        label: "Giám sát Môi trường & QCVN",
        keywords: "environment pm25 co nh3 ph cold room qcvn moi truong",
        badge: "/environment",
        icon: ThermometerSun,
        run: () => router.push("/environment"),
      },
      {
        id: "nav-mes",
        group: "Phân hệ",
        label: "Sản xuất & Truy xuất Lô HACCP (MES)",
        keywords: "mes haccp batch lot thanh trung",
        badge: "/mes",
        icon: FlaskConical,
        run: () => router.push("/mes"),
      },
      {
        id: "nav-ems",
        group: "Phân hệ",
        label: "Năng lượng & Tín chỉ Carbon (EMS)",
        keywords: "ems energy kwh evn carbon cos phi",
        badge: "/ems",
        icon: Zap,
        run: () => router.push("/ems"),
      },
      {
        id: "nav-analytics",
        group: "Phân hệ",
        label: "Telemetry & Bảo trì Dự đoán (OEE)",
        keywords: "analytics oee iso 10816 vibration bearing",
        badge: "/analytics",
        icon: Activity,
        run: () => router.push("/analytics"),
      },
      {
        id: "nav-cmms",
        group: "Phân hệ",
        label: "Phiếu Bảo Trì & Kho Phụ Tùng (CMMS)",
        keywords: "cmms spare parts kho phu tung work order",
        badge: "/cmms",
        icon: Wrench,
        run: () => router.push("/cmms"),
      },
      {
        id: "nav-rules",
        group: "Phân hệ",
        label: "Cảnh báo ISA-18.2 & Luật Tự động",
        keywords: "rules alarms isa-18.2 unack ack",
        badge: "/rules",
        icon: BellRing,
        run: () => router.push("/rules"),
      },
      {
        id: "nav-vision",
        group: "Phân hệ",
        label: "Giám sát Thị giác AI (An toàn PPE & QC)",
        keywords: "vision camera ai ppe qc bottle",
        badge: "/vision",
        icon: ScanEye,
        run: () => router.push("/vision"),
      },
      {
        id: "nav-blockchain",
        group: "Phân hệ",
        label: "Chuỗi khối & Truy xuất QR",
        keywords: "blockchain merkle qr passport trace",
        badge: "/blockchain",
        icon: Blocks,
        run: () => router.push("/blockchain"),
      },
      {
        id: "nav-audit",
        group: "Phân hệ",
        label: "Nhật ký SOE, SHA-256 Ledger & Báo cáo A4",
        keywords: "audit esg qcvn sha256 pdf report",
        badge: "/audit",
        icon: ClipboardCheck,
        run: () => router.push("/audit"),
      },
      {
        id: "nav-hardware",
        group: "Phân hệ",
        label: "ISA-95 UNS Tag Browser & Edge SDK",
        keywords: "uns opc-ua sparkplug esp32 hardware",
        badge: "/hardware",
        icon: Cpu,
        run: () => router.push("/hardware"),
      },
      ...[
        { code: "MTR-01", desc: "Động cơ Biến tần Trục A (VFD)" },
        { code: "PMP-01", desc: "Bơm Cao áp & Bồn Thanh trùng" },
        { code: "VLV-01", desc: "Van Làm mát Tuyến tính (PID Valve)" },
        { code: "FAN-01", desc: "Quạt Hút Khẩn cấp Phân xưởng" },
        { code: "ENV-GAS", desc: "Cảm biến Khí độc CO / NH3" },
        { code: "ENV-WW", desc: "Trạm Quan trắc Nước thải QCVN 40" },
        { code: "ENV-COLD", desc: "Kho lạnh Bảo quản -18°C" },
        { code: "ENV-PM25", desc: "Cảm biến Bụi mịn PM2.5" },
      ].map((d) => ({
        id: `dev-${d.code}`,
        group: "Thiết bị" as const,
        label: `Mở Bảng điều khiển ${d.code} — ${d.desc}`,
        keywords: `${d.code} ${d.desc} loto valve motor pump`,
        badge: d.code,
        icon: Sliders,
        run: () => {
          router.push(`/scada?device=${d.code}`);
          window.dispatchEvent(new CustomEvent("nexus-select-device", { detail: d.code }));
        },
      })),
      {
        id: "act-pid-on",
        group: "Thao tác Nhanh",
        label: "Bật Vòng kín PID Auto (SP = 60°C)",
        keywords: "pid auto loop enable 60",
        badge: "PID",
        icon: Gauge,
        run: async () => {
          if (!canOperate) {
            toast("Vai trò hiện tại không có quyền bật PID.", "warning");
            return;
          }
          const res = await fetch("/api/control/pid", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ enabled: true, setpointTempC: 60, kp: 2.8, ki: 0.35, kd: 0.9 }),
          });
          if (res.ok) toast("Đã bật Vòng kín PID Auto (SP = 60°C)!", "success");
        },
      },
      {
        id: "act-clear-faults",
        group: "Thao tác Nhanh",
        label: "Khôi phục Hệ thống & Xóa Sự cố Liên động",
        keywords: "reset clear faults interlock",
        badge: "RESET",
        icon: RotateCcw,
        run: async () => {
          if (!canOperate) {
            toast("Vai trò hiện tại không có quyền khôi phục hệ thống.", "warning");
            return;
          }
          const res = await fetch("/api/control/fault-inject", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ faultType: "CLEAR_FAULTS" }),
          });
          if (res.ok) toast("Đã khôi phục toàn bộ dây chuyền về trạng thái chuẩn!", "success");
        },
      },
      {
        id: "act-wallboard",
        group: "Thao tác Nhanh",
        label: "Bật / Tắt Chế độ Trình chiếu Wallboard (F11)",
        keywords: "wallboard fullscreen trinh chieu",
        badge: "F11",
        icon: Maximize2,
        run: onToggleWallboard,
      },
      {
        id: "act-shift",
        group: "Thao tác Nhanh",
        label: "Mở Biên bản Bàn giao Ca trực Điện tử",
        keywords: "shift handover giao ca",
        badge: "SHIFT",
        icon: Clock,
        run: onOpenShift,
      },
      {
        id: "act-advisor",
        group: "Thao tác Nhanh",
        label: "Mở Chẩn đoán Nguyên nhân Gốc rễ (ARIA)",
        keywords: "ai advisor chan doan",
        badge: "AI",
        icon: BrainCircuit,
        run: onOpenAdvisor,
      },
    ],
    [router, toast, canOperate, onToggleWallboard, onOpenShift, onOpenAdvisor]
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.label.toLowerCase().includes(q) ||
        it.keywords.toLowerCase().includes(q) ||
        it.group.toLowerCase().includes(q)
    );
  }, [items, query]);

  React.useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  if (!open) return null;

  function execute(item: PaletteItem) {
    onClose();
    setQuery("");
    void item.run();
  }

  return (
    <div
      className="fixed inset-0 z-[95] flex items-start justify-center pt-16 sm:pt-24 p-4 bg-black/75 backdrop-blur-sm no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-slate-700/80 bg-slate-950/95 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-3.5 border-b border-slate-800 flex items-center gap-3">
          <Search className="h-4 w-4 text-cyan-400 shrink-0" />
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              }
              if (e.key === "Enter" && filtered[activeIndex]) {
                e.preventDefault();
                execute(filtered[activeIndex]);
              }
            }}
            placeholder="Gõ mã thiết bị (MTR-01, PMP-01, LOTO, PID), phân hệ hoặc lệnh điều khiển..."
            className="border-0 bg-transparent focus-visible:ring-0 h-9 text-sm text-slate-100"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              Không tìm thấy lệnh hoặc thiết bị phù hợp.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => execute(item)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left text-xs transition cursor-pointer ${
                    active
                      ? "bg-cyan-500/20 text-white border border-cyan-500/40"
                      : "text-slate-300 hover:bg-slate-900"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 text-cyan-400 shrink-0" />
                    <span className="truncate font-semibold">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {item.group}
                    </Badge>
                    {item.badge && (
                      <Badge variant="default" className="text-[10px] font-mono">
                        {item.badge}
                      </Badge>
                    )}
                    {active && <CornerDownLeft className="h-3.5 w-3.5 text-cyan-400" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-800 bg-slate-900/60 text-[11px] text-slate-400 flex items-center justify-between">
          <span>↑↓ Di chuyển • Enter thực thi • Esc đóng</span>
          <span className="font-mono">NEXUS SCADA • ENTERPRISE</span>
        </div>
      </div>
    </div>
  );
}
