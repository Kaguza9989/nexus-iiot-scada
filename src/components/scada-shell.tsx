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
} from "lucide-react";
import type { SessionPayload } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/utils";
import { IndustrialAudio } from "@/lib/alarm-sound";
import { ThemeToggle, useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";

const NAV_ITEMS = [
  {
    href: "/scada",
    label: "Trung tâm SCADA & Digital Twin",
    icon: Gauge,
  },
  {
    href: "/analytics",
    label: "Telemetry & Bảo trì Dự đoán",
    icon: Activity,
  },
  {
    href: "/rules",
    label: "Cảnh báo & Luật Tự động hóa",
    icon: BellRing,
  },
  {
    href: "/audit",
    label: "Nhật ký OT & Báo cáo ESG",
    icon: ClipboardCheck,
  },
  {
    href: "/hardware",
    label: "Cổng Mở Rộng Phần Cứng (Edge SDK)",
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

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    IndustrialAudio.setEnabled(next);
    toast(next ? "Đã bật âm thanh còi cảnh báo OT" : "Đã tắt âm thanh cảnh báo", "info");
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

      {/* Left SCADA Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 border-r bg-card flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-5 border-b flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-cyan-500 via-sky-600 to-blue-700 flex items-center justify-center text-white shadow-lg shadow-cyan-500/25">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-lg tracking-tight">NEXUS</span>
                <Badge variant="default" className="text-[10px] px-1.5 py-0">
                  SCADA
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground">IIoT Control & ESG Platform</p>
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
                VIRTUAL PLC DIGITAL TWIN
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
            Phân hệ SCADA / IIoT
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
              JWT HttpOnly • RBAC {session.role} • E-STOP 2 lớp • Auto-Interlock &lt;500ms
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
        <header className="h-16 border-b bg-card/80 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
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
                <span className="text-sm font-extrabold">NEXUS SCADA IIoT</span>
                <Badge
                  variant={session.role === "VIEWER" ? "warning" : "success"}
                  className="text-[10px]"
                >
                  {ROLE_LABELS[session.role] || session.role}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground truncate">
                {session.department} • Mã thẻ: {session.badgeCode}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSound}
              title={soundOn ? "Tắt còi cảnh báo" : "Bật còi cảnh báo"}
              className="h-9 px-3 rounded-xl border bg-background hover:bg-accent flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
            >
              {soundOn ? (
                <Volume2 className="h-4 w-4 text-cyan-500" />
              ) : (
                <VolumeX className="h-4 w-4 text-muted-foreground" />
              )}
              <span className="hidden sm:inline">{soundOn ? "Còi OT: Bật" : "Còi OT: Tắt"}</span>
            </button>
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1520px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
