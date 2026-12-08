import Link from "next/link";
import {
  Radio,
  Cpu,
  Activity,
  ShieldAlert,
  ArrowRight,
  Lock,
  CheckCircle2,
  Gauge,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { ThemeToggle } from "@/components/providers";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [session, deviceCount, ruleCount, readingCount] = await Promise.all([
    getSession(),
    prisma.device.count(),
    prisma.automationRule.count({ where: { enabled: true } }),
    prisma.telemetryReading.count(),
  ]);

  const targetHref = session ? "/scada" : "/login";

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="border-b bg-card/70 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-cyan-500 via-sky-600 to-blue-700 flex items-center justify-center text-white shadow-lg shadow-cyan-500/25">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <span className="font-extrabold text-lg tracking-tight">NEXUS SCADA</span>
              <span className="hidden sm:inline-block ml-2 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/15 text-primary">
                AI Vision &amp; LLM • Blockchain • Industrial AIoT
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link
              href={targetHref}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-bold shadow-sm hover:bg-primary/90 transition"
            >
              {session ? "Vào Phòng Điều hành SCADA" : "Đăng nhập Vận hành"}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden py-14 sm:py-22 px-4 sm:px-6">
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-cyan-500/15 via-transparent to-transparent" />
          <div className="max-w-5xl mx-auto text-center space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border bg-card text-xs font-bold text-primary shadow-sm">
              <Activity className="h-3.5 w-3.5" />
              <span>Giám sát Thị giác AI &amp; Trợ lý ARIA • Chuỗi khối Truy xuất QR • IIoT SCADA Thời gian thực</span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-tight">
              Giám sát Môi trường &{" "}
              <span className="bg-gradient-to-r from-cyan-400 via-sky-500 to-blue-600 bg-clip-text text-transparent">
                Điều khiển Công nghiệp Thông minh
              </span>
            </h1>

            <p className="text-base sm:text-lg text-muted-foreground max-w-3xl mx-auto leading-relaxed">
              <strong>NEXUS SCADA</strong> kết hợp Hybrid Edge Engine streaming thời gian thực (SSE 1 giây), sơ đồ P&ID Digital Twin chuyển động theo RPM/áp suất, bảo trì dự đoán vòng bi ISO 10816, khóa liên động an toàn &lt;500ms và cổng REST/MQTT cho phần cứng ESP32 thật.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <Link
                href={targetHref}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-primary text-primary-foreground font-bold shadow-lg shadow-primary/25 hover:bg-primary/90 transition"
              >
                {session ? "Mở Trung tâm SCADA ngay" : "Đăng nhập Hệ thống Vận hành"}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#modules"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border bg-card hover:bg-accent font-semibold transition"
              >
                <Lock className="h-4 w-4 text-emerald-500" />
                Kiến trúc OT/IT & 4 Phân hệ
              </a>
            </div>

            {/* Live DB Counts */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-8 max-w-4xl mx-auto">
              <div className="rounded-2xl border bg-card p-4">
                <p className="text-3xl font-extrabold text-primary tabular-nums">{deviceCount}</p>
                <p className="text-xs text-muted-foreground mt-1">Thiết bị & Cảm biến IIoT</p>
              </div>
              <div className="rounded-2xl border bg-card p-4">
                <p className="text-3xl font-extrabold text-emerald-500 tabular-nums">{ruleCount}</p>
                <p className="text-xs text-muted-foreground mt-1">Luật Tự động hóa Active</p>
              </div>
              <div className="rounded-2xl border bg-card p-4">
                <p className="text-3xl font-extrabold text-amber-500 tabular-nums">{readingCount}</p>
                <p className="text-xs text-muted-foreground mt-1">Bản ghi Time-Series DB</p>
              </div>
              <div className="rounded-2xl border bg-card p-4">
                <p className="text-3xl font-extrabold text-cyan-400 tabular-nums">&lt;500ms</p>
                <p className="text-xs text-muted-foreground mt-1">Khóa Liên động An toàn</p>
              </div>
            </div>
          </div>
        </section>

        <section id="modules" className="py-10 px-4 sm:px-6 max-w-7xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="rounded-2xl border bg-card p-5 space-y-2.5">
              <Gauge className="h-8 w-8 text-cyan-500" />
              <h2 className="font-bold">1. Digital Twin & Điều khiển</h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Sơ đồ P&ID SVG động (cánh quạt RPM, bồn áp suất, van điện từ), Fault Injection và nút E-STOP 2 bước.
              </p>
            </div>
            <div className="rounded-2xl border bg-card p-5 space-y-2.5">
              <Activity className="h-8 w-8 text-emerald-500" />
              <h2 className="font-bold">2. Bảo trì Dự đoán & OEE</h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Đồ thị sóng thời gian thực, phát hiện sớm mòn vòng bi theo chuẩn ISO 10816 & tính OEE nhà máy.
              </p>
            </div>
            <div className="rounded-2xl border bg-card p-5 space-y-2.5">
              <ShieldAlert className="h-8 w-8 text-amber-500" />
              <h2 className="font-bold">3. Luật Tự động & Interlock</h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                No-code Rules Engine: NẾU Nhiệt độ &gt; 95°C THÌ ngắt rơ-le &amp; mở Van làm mát 100% tức thì.
              </p>
            </div>
            <div className="rounded-2xl border bg-card p-5 space-y-2.5">
              <Cpu className="h-8 w-8 text-violet-500" />
              <h2 className="font-bold">4. Cổng Mở Rộng Edge Gateway SDK</h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Nền tảng thu thập dữ liệu thời gian thực, hỗ trợ đấu nối PLC/Cảm biến Modbus TCP, OPC-UA và Edge Gateway ESP32 qua API Token bảo mật.
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-2xl border bg-card p-5 flex flex-wrap items-center justify-between gap-4 text-xs">
            <span className="font-bold text-primary">Tiêu chuẩn Bảo mật Công nghiệp OT/IT:</span>
            <div className="flex flex-wrap gap-3">
              {[
                "Xác thực Phiên OT Bảo mật & Mã hóa",
                "RBAC 3 cấp (Director / Engineer / Viewer)",
                "LOTO Safety & E-STOP 2-Step Confirmation",
                "SOE Audit Log & QCVN/OSHA ESG Export",
              ].map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  {t}
                </span>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
