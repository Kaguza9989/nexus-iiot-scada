"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Cpu,
  Gauge,
  BellRing,
  ClipboardCheck,
  Radio,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  Volume2,
  VolumeX,
  Zap,
  FlaskConical,
  Wrench,
  BrainCircuit,
  OctagonAlert,
  RotateCcw,
  CheckCircle2,
  Clock,
  Search,
  Maximize2,
  Minimize2,
  ScanEye,
  Blocks,
  ThermometerSun,
  Wifi,
  WifiOff,
  RefreshCw,
} from "lucide-react";
import type { SessionPayload } from "@/lib/auth";
import { getCurrentShiftInfo, ROLE_LABELS } from "@/lib/utils";
import { IndustrialAudio } from "@/lib/alarm-sound";
import { ThemeToggle, useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AiAdvisorDrawer } from "@/components/scada/ai-advisor-drawer";
import { ShiftHandoverDrawer } from "@/components/scada/shift-handover-drawer";
import { CommandPalette } from "@/components/scada/command-palette";
import { CopilotWidget } from "@/components/scada/copilot-widget";
import { useTelemetryStream } from "@/components/scada/telemetry-stream-context";

const NAV_ITEMS = [
  {
    href: "/scada",
    label: "Trung tâm SCADA & Digital Twin",
    icon: Gauge,
  },
  {
    href: "/environment",
    label: "Giám sát Môi trường & QCVN",
    icon: ThermometerSun,
  },
  {
    href: "/mes",
    label: "Sản xuất & HACCP (MES)",
    icon: FlaskConical,
  },
  {
    href: "/ems",
    label: "Năng lượng & Carbon (EMS)",
    icon: Zap,
  },
  {
    href: "/analytics",
    label: "Telemetry & OEE",
    icon: Activity,
  },
  {
    href: "/cmms",
    label: "Bảo trì Thiết bị (CMMS)",
    icon: Wrench,
  },
  {
    href: "/rules",
    label: "Cảnh báo ISA-18.2 & Luật",
    icon: BellRing,
  },
  {
    href: "/vision",
    label: "Giám sát Thị giác AI",
    icon: ScanEye,
  },
  {
    href: "/blockchain",
    label: "Chuỗi khối & Truy xuất QR",
    icon: Blocks,
  },
  {
    href: "/audit",
    label: "Nhật ký SOE & Báo cáo ESG",
    icon: ClipboardCheck,
  },
  {
    href: "/hardware",
    label: "Không gian Dữ liệu & Cổng Edge",
    icon: Cpu,
  },
];

export function ScadaShell({
  session,
  children,
}: {
  session: SessionPayload;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { toast } = useToast();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [soundOn, setSoundOn] = React.useState(true);
  const [clock, setClock] = React.useState("");

  // Global Topbar E-STOP + ARIA Assistant + AI Advisor + Shift Handover + Palette/Wallboard state
  const [advisorOpen, setAdvisorOpen] = React.useState(false);
  const [ariaOpen, setAriaOpen] = React.useState(false);
  const [shiftOpen, setShiftOpen] = React.useState(false);
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [wallboardMode, setWallboardMode] = React.useState(false);
  const shiftInfo = getCurrentShiftInfo();
  const {
    snapshot: liveSnapshot,
    status: streamStatus,
    reconnectNow,
    pushSnapshot,
  } = useTelemetryStream();
  const [eStopActive, setEStopActive] = React.useState(
    Boolean(liveSnapshot?.eStopActive)
  );
  const [eStopModalOpen, setEStopModalOpen] = React.useState(false);
  const [eStopInput, setEStopInput] = React.useState("");
  const [eStopBusy, setEStopBusy] = React.useState(false);

  const canOperate =
    session.role === "PLANT_DIRECTOR" || session.role === "CONTROL_ENGINEER";

  React.useEffect(() => {
    const updateClock = () => {
      setClock(
        new Date().toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  React.useEffect(() => {
    if (liveSnapshot?.eStopActive !== undefined) {
      setEStopActive(liveSnapshot.eStopActive);
    }
  }, [liveSnapshot?.eStopActive]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    const onSetWallboard = (e: Event) => {
      const next = Boolean((e as CustomEvent<boolean>).detail);
      setWallboardMode(next);
      window.dispatchEvent(new CustomEvent("nexus-wallboard-change", { detail: next }));
    };
    const onOpenDrawer = (e: Event) => {
      const target = (e as CustomEvent<string>).detail;
      if (target === "SHIFT_HANDOVER") setShiftOpen(true);
      else if (target === "AI_ADVISOR") setAdvisorOpen(true);
      else if (target === "COMMAND_PALETTE") setPaletteOpen(true);
      else if (target === "CLOSE_ALL") {
        setShiftOpen(false);
        setAdvisorOpen(false);
        setPaletteOpen(false);
      }
    };
    const onSetSound = (e: Event) => {
      const next = Boolean((e as CustomEvent<boolean>).detail);
      setSoundOn(next);
      IndustrialAudio.setEnabled(next);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("nexus-set-wallboard", onSetWallboard);
    window.addEventListener("nexus-open-drawer", onOpenDrawer);
    window.addEventListener("nexus-set-sound", onSetSound);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("nexus-set-wallboard", onSetWallboard);
      window.removeEventListener("nexus-open-drawer", onOpenDrawer);
      window.removeEventListener("nexus-set-sound", onSetSound);
    };
  }, []);

  function toggleWallboardMode() {
    setWallboardMode((prev) => {
      const next = !prev;
      window.dispatchEvent(new CustomEvent("nexus-wallboard-change", { detail: next }));
      if (next) {
        try {
          if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
            void document.documentElement.requestFullscreen();
          }
        } catch {
          // ignore fullscreen policy restriction
        }
        toast("Đã bật Chế độ Trình chiếu Wallboard toàn màn hình!", "info");
      } else {
        try {
          if (document.exitFullscreen && document.fullscreenElement) {
            void document.exitFullscreen();
          }
        } catch {
          // ignore
        }
      }
      return next;
    });
  }

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    IndustrialAudio.setEnabled(next);
    toast(next ? "Đã bật âm thanh còi cảnh báo OT" : "Đã tắt âm thanh cảnh báo", "info");
  }

  async function handleGlobalEStop(action: "TRIGGER" | "RESET") {
    if (!canOperate) {
      toast("Tài khoản VIEWER không có quyền kích hoạt E-STOP.", "warning");
      return;
    }
    setEStopBusy(true);
    try {
      const res = await fetch("/api/control/estop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          confirmationCode: action === "TRIGGER" ? eStopInput : "RESET",
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        snapshot?: import("@/server/engine/plant-engine").PlantSnapshot;
      };
      if (!res.ok) {
        toast(json.error || "Xác nhận E-STOP thất bại.", "warning");
        return;
      }
      if (json.snapshot) {
        pushSnapshot(json.snapshot);
      }
      setEStopActive(Boolean(json.snapshot?.eStopActive));
      setEStopModalOpen(false);
      setEStopInput("");
      if (action === "TRIGGER") {
        IndustrialAudio.playAlarmBeep();
        toast("ĐÃ KÍCH HOẠT E-STOP TOÀN NHÀ MÁY VSIP-02!", "warning");
      } else {
        toast("Đã Reset E-STOP thành công.", "success");
      }
    } finally {
      setEStopBusy(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    toast("Đã đăng xuất khỏi trạm vận hành SCADA.", "info");
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Left SCADA Sidebar (collapsed in Wallboard Mode) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 border-r border-border/80 bg-card/85 backdrop-blur-xl flex flex-col transition-transform duration-200 ${
          wallboardMode ? "hidden" : "lg:static lg:translate-x-0"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="p-5 border-b flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-cyan-500 via-sky-600 to-blue-700 flex items-center justify-center text-white shadow-lg shadow-cyan-500/25">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-base tracking-tight">NEXUS SCADA</span>
                <Badge variant="default" className="text-[9px] px-1.5 py-0">
                  ENTERPRISE
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground">IIoT • MES • EMS • CMMS</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1 text-muted-foreground hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Plant Node Status */}
        <div className="px-4 pt-4">
          <div className="rounded-xl border bg-muted/40 p-3 space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-emerald-500 flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                DIGITAL TWIN OT/IIOT • LIVE
              </span>
              <span className="font-mono text-muted-foreground tabular-nums">{clock}</span>
            </div>
            <p className="text-xs font-bold leading-snug">
              Nhà máy Thực phẩm &amp; Đồ uống VSIP-02 (KCN VSIP Bình Dương)
            </p>
            <p className="text-[11px] text-muted-foreground">Phân khu A (OT) • Phân khu B (ESG)</p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <p className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Phân hệ Enterprise IIoT
          </p>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? "bg-primary text-primary-foreground shadow-md shadow-primary/20 font-bold"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* OT Security Badge */}
        <div className="px-4 pb-3">
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3 text-[11px] space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-cyan-500">
              <ShieldCheck className="h-3.5 w-3.5" />
              Bảo mật OT/IT Đa lớp
            </div>
            <p className="text-muted-foreground leading-relaxed">
              RBAC {session.role} • LOTO An toàn • E-STOP 2 lớp • Interlock &lt;500ms
            </p>
          </div>
        </div>

        {/* Operator Profile */}
        <div className="p-4 border-t flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-primary/15 text-primary font-bold text-xs flex items-center justify-center shrink-0">
            {session.badgeCode.slice(0, 3)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold truncate">{session.fullName}</p>
            <p className="text-[11px] text-muted-foreground truncate">
              {ROLE_LABELS[session.role] || session.role}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Đăng xuất"
            className="p-2 rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar with generous height & Global E-STOP + AI Advisor */}
        <header className="min-h-[4.5rem] py-2.5 border-b bg-card/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border hover:bg-accent"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-extrabold">NEXUS SCADA</span>
                <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-cyan-500/40 text-cyan-400">
                  ENTERPRISE
                </Badge>
                <Badge
                  variant={
                    session.role === "VIEWER"
                      ? "warning"
                      : session.role === "SAFETY_AUDITOR"
                      ? "default"
                      : "success"
                  }
                  className="text-[10px]"
                >
                  {ROLE_LABELS[session.role] || session.role}
                </Badge>
                <Badge suppressHydrationWarning variant="outline" className="text-[10px] font-mono hidden sm:inline-flex">
                  {shiftInfo.shiftName}
                </Badge>
                {streamStatus === "LIVE" ? (
                  <Badge variant="success" className="text-[10px] hidden sm:inline-flex">
                    <Wifi className="h-3 w-3" />
                    Realtime LIVE
                  </Badge>
                ) : (
                  <button
                    type="button"
                    onClick={reconnectNow}
                    title="Bấm để kết nối lại luồng Telemetry SSE"
                    className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-bold text-rose-500 hover:bg-rose-500/25 cursor-pointer"
                  >
                    {streamStatus === "DISCONNECTED" ? (
                      <WifiOff className="h-3 w-3" />
                    ) : (
                      <RefreshCw className="h-3 w-3 animate-spin" />
                    )}
                    {streamStatus === "DISCONNECTED"
                      ? "Mất kết nối • Thử lại"
                      : "Đang kết nối lại..."}
                  </button>
                )}
              </div>
              <p className="text-xs text-muted-foreground truncate">
                {session.department} • Thẻ: {session.badgeCode}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-end">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPaletteOpen(true)}
              className="border-slate-700/80 bg-muted/40 hover:bg-accent text-xs font-semibold"
              title="Hộp lệnh điều khiển nhanh (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5 text-cyan-400" />
              <span className="hidden lg:inline">Tìm lệnh</span>
              <kbd className="hidden xl:inline-block px-1.5 py-0.5 text-[10px] font-mono rounded bg-background border">
                Ctrl+K
              </kbd>
            </Button>

            <Button
              size="sm"
              variant={wallboardMode ? "default" : "outline"}
              onClick={toggleWallboardMode}
              title="Chế độ Trình chiếu Màn hình lớn (Wallboard)"
              className="text-xs font-bold"
            >
              {wallboardMode ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5 text-cyan-400" />
              )}
              <span className="hidden xl:inline">
                {wallboardMode ? "Thoát Wallboard" : "Wallboard (F11)"}
              </span>
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={() => setShiftOpen(true)}
              className="border-cyan-500/40 bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20 font-bold"
            >
              <Clock className="h-4 w-4" />
              <span className="hidden md:inline">Bàn giao Ca trực</span>
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={() => setAriaOpen(true)}
              className="border-indigo-500/40 bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20 font-bold"
            >
              <BrainCircuit className="h-4 w-4" />
              <span className="hidden md:inline">Trợ lý Kỹ thuật ARIA</span>
            </Button>

            {eStopActive ? (
              <Button
                size="sm"
                variant="outline"
                disabled={!canOperate || eStopBusy}
                onClick={() => void handleGlobalEStop("RESET")}
                className="border-emerald-500 text-emerald-500 font-bold"
              >
                <RotateCcw className="h-4 w-4" />
                Reset E-STOP
              </Button>
            ) : (
              <Button
                size="sm"
                variant="destructive"
                disabled={!canOperate || eStopBusy}
                onClick={() => setEStopModalOpen(true)}
                className="font-extrabold shadow-md shadow-rose-600/30"
              >
                <OctagonAlert className="h-4 w-4" />
                <span className="hidden sm:inline">E-STOP (DỪNG KHẨN CẤP)</span>
                <span className="sm:hidden">E-STOP</span>
              </Button>
            )}

            <button
              type="button"
              onClick={toggleSound}
              title={soundOn ? "Tắt còi cảnh báo" : "Bật còi cảnh báo"}
              className="h-8 px-2.5 rounded-lg border bg-background hover:bg-accent flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
            >
              {soundOn ? (
                <Volume2 className="h-4 w-4 text-cyan-500" />
              ) : (
                <VolumeX className="h-4 w-4 text-muted-foreground" />
              )}
            </button>
            <ThemeToggle />
          </div>
        </header>

        {/* Generous top padding so h1 headings are never clipped by sticky Topbar */}
        <main
          className={`flex-1 pt-8 sm:pt-10 pb-10 px-4 sm:px-6 lg:px-8 w-full mx-auto ${
            wallboardMode ? "max-w-[1920px]" : "max-w-[1520px]"
          }`}
        >
          {children}
        </main>
      </div>

      <AiAdvisorDrawer
        open={advisorOpen}
        onClose={() => setAdvisorOpen(false)}
        canOperate={canOperate}
      />

      <ShiftHandoverDrawer
        open={shiftOpen}
        onClose={() => setShiftOpen(false)}
        canOperate={canOperate}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        canOperate={canOperate}
        onOpenShift={() => setShiftOpen(true)}
        onOpenAdvisor={() => setAdvisorOpen(true)}
        onToggleWallboard={toggleWallboardMode}
      />

      <CopilotWidget open={ariaOpen} onOpenChange={setAriaOpen} />

      {/* Global 2-Step E-STOP Modal */}
      {eStopModalOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border-2 border-rose-500 bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-500">
              <OctagonAlert className="h-8 w-8 shrink-0" />
              <div>
                <h3 className="text-lg font-extrabold">XÁC NHẬN DỪNG KHẨN CẤP 2 BƯỚC</h3>
                <p className="text-xs text-muted-foreground">
                  Lệnh E-STOP ngắt ngay toàn bộ Phân khu A tại Nhà máy VSIP-02 và mở Van xả áp 100%.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase text-muted-foreground">
                Nhập chính xác mã <code className="text-rose-500 font-mono">ESTOP</code> để xác nhận:
              </label>
              <Input
                value={eStopInput}
                onChange={(e) => setEStopInput(e.target.value)}
                placeholder="ESTOP"
                className="font-mono uppercase font-bold"
                autoFocus
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setEStopModalOpen(false)}>
                Hủy bỏ
              </Button>
              <Button
                variant="destructive"
                disabled={eStopBusy || eStopInput.trim().toUpperCase() !== "ESTOP"}
                onClick={() => void handleGlobalEStop("TRIGGER")}
              >
                <CheckCircle2 className="h-4 w-4" />
                KÍCH HOẠT E-STOP NGAY
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
