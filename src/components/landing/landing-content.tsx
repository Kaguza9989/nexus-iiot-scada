"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Radio,
  Cpu,
  Activity,
  ShieldAlert,
  ArrowRight,
  Lock,
  CheckCircle2,
  Gauge,
  BrainCircuit,
  Blocks,
  AlertTriangle,
  Sparkles,
  Users,
  ThermometerSun,
  PlayCircle,
  Server,
  ShieldCheck,
} from "lucide-react";
import { ThemeToggle } from "@/components/providers";
import { LangToggle, useLanguage } from "@/components/i18n-context";
import { SITE_CONFIG } from "@/lib/site-config";

export function LandingContent({
  isLoggedIn,
  deviceCount,
  ruleCount,
  readingCount,
}: {
  isLoggedIn: boolean;
  deviceCount: number;
  ruleCount: number;
  readingCount: number;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const targetHref = isLoggedIn ? "/environment" : "/login";
  const demoHref = isLoggedIn ? "/environment?demo=1&reset=1" : "/login?demo=1";

  React.useEffect(() => {
    router.prefetch(demoHref);
    if (isLoggedIn) {
      router.prefetch("/environment");
      router.prefetch("/scada");
      router.prefetch("/blockchain");
      router.prefetch("/trace/VSIP-2026-001");
    } else {
      router.prefetch("/login");
    }
  }, [demoHref, isLoggedIn, router]);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="border-b bg-card/80 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-cyan-500 via-sky-600 to-blue-700 flex items-center justify-center text-white shadow-lg shadow-cyan-500/25">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <span className="font-extrabold text-lg tracking-tight">{SITE_CONFIG.projectName}</span>
              <span className="hidden md:inline-block ml-2 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/15 text-primary">
                {SITE_CONFIG.competitionTrack}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <LangToggle />
            <ThemeToggle />
            <Link
              href={targetHref}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-bold shadow-sm hover:bg-primary/90 transition"
            >
              {isLoggedIn
                ? t("Vào Phòng Điều hành SCADA", "Open SCADA Center")
                : t("Đăng nhập Vận hành", "Operator Login")}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden py-12 sm:py-18 px-4 sm:px-6">
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-cyan-500/15 via-transparent to-transparent" />
          <div className="max-w-5xl mx-auto text-center space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border bg-card text-xs font-bold text-primary shadow-sm">
              <Activity className="h-3.5 w-3.5" />
              <span>
                {t(
                  "AI Vision & Trợ lý ARIA • Blockchain Truy xuất QR • IIoT SCADA Thời gian thực",
                  "AI Vision & ARIA Copilot • Blockchain QR Traceability • Real-time IIoT SCADA"
                )}
              </span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-tight">
              {t("Giám sát Môi trường &", "Environmental Monitoring &")}{" "}
              <span className="bg-gradient-to-r from-cyan-400 via-sky-500 to-blue-600 bg-clip-text text-transparent">
                {t("Điều khiển Công nghiệp IIoT", "Smart Industrial IIoT Control")}
              </span>
            </h1>

            <p className="text-base sm:text-lg text-muted-foreground max-w-3xl mx-auto leading-relaxed">
              {t(
                "NEXUS SCADA hợp nhất giám sát môi trường (PM2.5, CO, NH₃, pH, nhiệt – ẩm kho lạnh), điều khiển thiết bị công nghiệp qua Digital Twin P&ID, chẩn đoán AI tạo sinh/thị giác máy tính và chuỗi khối xác thực dữ liệu chống sửa đổi.",
                "NEXUS SCADA unifies environmental monitoring (PM2.5, CO, NH₃, pH, cold-room), P&ID Digital Twin actuator control, Generative & Computer Vision AI diagnostics, and tamper-evident Blockchain verification."
              )}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <Link
                href={demoHref}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-primary text-primary-foreground font-bold shadow-lg shadow-primary/25 hover:bg-primary/90 transition"
              >
                <PlayCircle className="h-5 w-5" />
                {t("Xem demo (Demo Mode 3–5 phút)", "Launch Interactive Demo")}
              </Link>
              <Link
                href={targetHref}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border bg-card hover:bg-accent font-semibold transition"
              >
                {isLoggedIn
                  ? t("Vào hệ thống SCADA", "Open SCADA Console")
                  : t("Đăng nhập tài khoản", "Operator Login")}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#architecture"
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl border bg-card hover:bg-accent font-semibold transition"
              >
                <Sparkles className="h-4 w-4 text-cyan-500" />
                {t("Kiến trúc hệ thống", "System Architecture")}
              </a>
            </div>

            {/* Live DB Counts */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 max-w-4xl mx-auto">
              <div className="rounded-2xl border bg-card p-4">
                <p className="text-3xl font-extrabold text-primary tabular-nums">{deviceCount}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {t("Thiết bị & Cảm biến IIoT", "IIoT Devices & Sensors")}
                </p>
              </div>
              <div className="rounded-2xl border bg-card p-4">
                <p className="text-3xl font-extrabold text-emerald-500 tabular-nums">{ruleCount}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {t("Luật Liên động Active", "Active Interlock Rules")}
                </p>
              </div>
              <div className="rounded-2xl border bg-card p-4">
                <p className="text-3xl font-extrabold text-amber-500 tabular-nums">{readingCount}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {t("Bản ghi Time-Series DB", "Time-Series DB Records")}
                </p>
              </div>
              <div className="rounded-2xl border bg-card p-4">
                <p className="text-3xl font-extrabold text-cyan-500 tabular-nums">&lt;500ms</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {t("Phản xạ Khóa Liên động", "Safety Interlock Latency")}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Problem & Solution */}
        <section id="problem-solution" className="py-10 px-4 sm:px-6 max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-6 space-y-3">
              <div className="flex items-center gap-2 text-rose-500 font-extrabold text-sm uppercase tracking-wide">
                <AlertTriangle className="h-5 w-5" />
                {t("1. Vấn đề thực tế tại Nhà máy", "1. Industrial Pain Points")}
              </div>
              <h2 className="text-xl font-extrabold">
                {t(
                  "Rủi ro sự cố môi trường, đứt gãy dữ liệu & thiếu minh bạch",
                  "Environmental Hazards, Siloed Telemetry & Audit Risks"
                )}
              </h2>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li>
                  •{" "}
                  {t(
                    "Cảm biến môi trường (bụi PM2.5, khí độc CO/NH₃, nước thải pH) và thiết bị chấp hành (động cơ, bơm, van, quạt) vận hành rời rạc, phản ứng chậm khi quá ngưỡng.",
                    "Disconnected air/wastewater sensors and actuators delay emergency responses during threshold breaches."
                  )}
                </li>
                <li>
                  •{" "}
                  {t(
                    "Khó phát hiện sớm dấu hiệu mòn vòng bi/quá nhiệt và thiếu công cụ xác nhận an toàn 2 lớp cho kỹ sư vận hành.",
                    "Lack of early predictive anomaly detection and multi-step safety confirmation for risky OT commands."
                  )}
                </li>
                <li>
                  •{" "}
                  {t(
                    "Nhật ký quan trắc môi trường QCVN và hồ sơ lô sản xuất truyền thống dễ bị chỉnh sửa hoặc khó kiểm chứng nguồn gốc.",
                    "Traditional QCVN environmental logs and batch records can be altered without cryptographic proof."
                  )}
                </li>
              </ul>
            </div>

            <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/5 p-6 space-y-3">
              <div className="flex items-center gap-2 text-emerald-500 font-extrabold text-sm uppercase tracking-wide">
                <CheckCircle2 className="h-5 w-5" />
                {t("2. Giải pháp NEXUS SCADA", "2. The NEXUS SCADA Solution")}
              </div>
              <h2 className="text-xl font-extrabold">
                {t(
                  "Hợp nhất 3 Trụ cột: AI + Blockchain + Industrial AIoT",
                  "Converged AI + Blockchain + Industrial AIoT Platform"
                )}
              </h2>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li>
                  •{" "}
                  {t(
                    "Giám sát tập trung 1 giây qua SSE (tự kết nối lại khi mất mạng), cảnh báo 3 cấp màu QCVN và điều khiển hai chiều P&ID kèm khóa LOTO & E-STOP 2 bước.",
                    "1s SSE realtime monitoring with auto-reconnect, 3-tier QCVN thresholds, and P&ID control with LOTO & 2-step E-STOP."
                  )}
                </li>
                <li>
                  •{" "}
                  {t(
                    "AI Vision (PPE & QC đóng gói), chẩn đoán rung ISO 10816 và Trợ lý ARIA hỗ trợ hỏi đáp dữ liệu có xác nhận người dùng trước lệnh nguy hiểm.",
                    "Edge AI Vision (PPE & QC), ISO 10816 bearing health analytics, and ARIA copilot with human-in-the-loop confirmation."
                  )}
                </li>
                <li>
                  •{" "}
                  {t(
                    "Chuỗi khối Nexus Chain (Merkle Root + SHA-256) niêm phong dữ liệu QCVN & lô HACCP kèm Hộ chiếu QR công khai /trace/[batchId].",
                    "Nexus Chain (Merkle Root + SHA-256) seals QCVN & HACCP batches with public QR passports."
                  )}
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* 3 Technology Pillars + 4 Core Capabilities */}
        <section id="modules" className="py-6 px-4 sm:px-6 max-w-7xl mx-auto space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-2xl border bg-card p-6 space-y-2.5">
              <div className="h-10 w-10 rounded-xl bg-cyan-500/15 text-cyan-500 flex items-center justify-center">
                <Gauge className="h-5 w-5" />
              </div>
              <h3 className="font-extrabold text-base">
                {t("Trụ cột IIoT & Giám sát Môi trường", "IIoT & Environmental Pillar")}
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {t(
                  "Sơ đồ P&ID Digital Twin, giám sát PM2.5/CO/NH₃/pH/Kho lạnh lọc theo thời gian, hộp đen DVR 120s, luật liên động <500ms và cổng ESP32/Modbus/OPC-UA.",
                  "P&ID Digital Twin, time-filtered PM2.5/CO/NH₃/pH monitoring, 120s DVR replay, <500ms interlocks, and ESP32/OPC-UA gateway."
                )}
              </p>
            </div>

            <div className="rounded-2xl border bg-card p-6 space-y-2.5">
              <div className="h-10 w-10 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center">
                <BrainCircuit className="h-5 w-5" />
              </div>
              <h3 className="font-extrabold text-base">
                {t("Trụ cột Trí tuệ Nhân tạo (AI)", "Artificial Intelligence Pillar")}
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {t(
                  "Phát hiện bất thường vòng bi ISO 10816, mô phỏng What-If, Camera AI kiểm tra PPE & sản phẩm lỗi, và Trợ lý kỹ thuật ARIA đọc telemetry realtime.",
                  "ISO 10816 bearing anomaly detection, What-If sandbox, AI Vision PPE/QC inspection, and ARIA technical assistant."
                )}
              </p>
            </div>

            <div className="rounded-2xl border bg-card p-6 space-y-2.5">
              <div className="h-10 w-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                <Blocks className="h-5 w-5" />
              </div>
              <h3 className="font-extrabold text-base">
                {t("Trụ cột Chuỗi khối (Blockchain)", "Blockchain & Traceability Pillar")}
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {t(
                  "Sổ cái Hash-chaining SHA-256, đúc Block kèm Merkle Root & chữ ký PoA, kiểm định phát hiện sửa trộm DB và truy xuất hộ chiếu số QR công khai.",
                  "SHA-256 hash-chained audit ledger, Merkle Root blocks, tamper detection testing, and public QR Product Passport."
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border bg-card p-5 space-y-2">
              <ThermometerSun className="h-7 w-7 text-emerald-500" />
              <h3 className="font-bold text-sm">{t("1. Giám sát Môi trường", "1. Environment Monitoring")}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {t(
                  "Ngưỡng màu An toàn / Cảnh báo / Nguy hiểm, lọc theo thời gian & xuất CSV.",
                  "3-tier color thresholds, time-range filtering, and CSV export."
                )}
              </p>
            </div>
            <div className="rounded-2xl border bg-card p-5 space-y-2">
              <Cpu className="h-7 w-7 text-cyan-500" />
              <h3 className="font-bold text-sm">{t("2. Điều khiển IIoT An toàn", "2. Safe IIoT Control")}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {t(
                  "PID Auto/Manual, LOTO, E-STOP 2 bước và modal xác nhận thao tác rủi ro cao.",
                  "PID Auto/Manual, LOTO, 2-step E-STOP, and dangerous-action confirmation."
                )}
              </p>
            </div>
            <div className="rounded-2xl border bg-card p-5 space-y-2">
              <ShieldAlert className="h-7 w-7 text-amber-500" />
              <h3 className="font-bold text-sm">{t("3. Cảnh báo & Phân quyền", "3. Alarms & RBAC")}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {t(
                  "Cảnh báo ISA-18.2 (ACK/CLEARED) và phân quyền 4 vai trò OT/IT chặt chẽ.",
                  "ISA-18.2 alarm lifecycle and strict 4-role OT/IT RBAC."
                )}
              </p>
            </div>
            <div className="rounded-2xl border bg-card p-5 space-y-2">
              <Lock className="h-7 w-7 text-violet-500" />
              <h3 className="font-bold text-sm">{t("4. Demo & Phần cứng thật", "4. Simulator & Real Edge")}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {t(
                  "Tích hợp Simulator vật lý mượt mà lẫn REST Edge SDK cho ESP32/Modbus.",
                  "Smooth physics simulator plus secured REST Edge SDK for ESP32/Modbus."
                )}
              </p>
            </div>
          </div>

          {/* System Architecture Diagram */}
          <div id="architecture" className="rounded-2xl border bg-card p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold">
                  {t("Kiến trúc Hội tụ 3 Trụ cột (AI + Blockchain + AIoT)", "Converged 3-Pillar Architecture")}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {t(
                    "Luồng dữ liệu khép kín từ cảm biến hiện trường / Simulator tới giám sát realtime, phân tích AI và niêm phong Blockchain.",
                    "End-to-end flow from field sensors / Simulator to realtime SSE, AI analytics, and Blockchain sealing."
                  )}
                </p>
              </div>
              <Link href={demoHref} className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1">
                {t("Chạy kịch bản Demo ngay", "Run Demo Scenario")}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-stretch text-xs">
              <div className="rounded-xl border border-cyan-500/40 bg-cyan-500/5 p-4 space-y-1.5">
                <span className="font-mono text-[10px] font-bold text-cyan-500">1. TẦNG THIẾT BỊ &amp; BIÊN</span>
                <p className="font-extrabold flex items-center gap-1.5">
                  <Cpu className="h-4 w-4 text-cyan-500" />
                  Cảm biến / ESP32 / Simulator
                </p>
                <p className="text-muted-foreground leading-relaxed">
                  PM2.5, CO/NH₃, pH, Kho lạnh, Động cơ MTR-01, Bơm PMP-01, Van VLV-01, Quạt FAN-01.
                </p>
              </div>

              <div className="rounded-xl border border-sky-500/40 bg-sky-500/5 p-4 space-y-1.5">
                <span className="font-mono text-[10px] font-bold text-sky-500">2. HYBRID EDGE ENGINE</span>
                <p className="font-extrabold flex items-center gap-1.5">
                  <Server className="h-4 w-4 text-sky-500" />
                  SSE 1s + Interlock &lt;500ms
                </p>
                <p className="text-muted-foreground leading-relaxed">
                  Thu thập qua /api/edge/ingest hoặc Simulator, đánh giá luật 3 mức, lưu Prisma SQLite/PostgreSQL.
                </p>
              </div>

              <div className="rounded-xl border border-indigo-500/40 bg-indigo-500/5 p-4 space-y-1.5">
                <span className="font-mono text-[10px] font-bold text-indigo-500">3. TRÍ TUỆ NHÂN TẠO (AI)</span>
                <p className="font-extrabold flex items-center gap-1.5">
                  <BrainCircuit className="h-4 w-4 text-indigo-500" />
                  ARIA + Vision + Anomaly
                </p>
                <p className="text-muted-foreground leading-relaxed">
                  Trợ lý ARIA hỏi đáp dữ liệu thật (có xác nhận lệnh nguy hiểm), Camera PPE/QC, Z-Score &amp; dự báo nhiệt.
                </p>
              </div>

              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/5 p-4 space-y-1.5">
                <span className="font-mono text-[10px] font-bold text-emerald-500">4. CHUỖI KHỐI &amp; BẢO MẬT</span>
                <p className="font-extrabold flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-500" />
                  SHA-256 + Merkle + QR
                </p>
                <p className="text-muted-foreground leading-relaxed">
                  Niêm phong QCVN &amp; lô HACCP, phát hiện sửa trộm DB, tra cứu công khai /trace/[batchId] Read-Only.
                </p>
              </div>
            </div>
          </div>

          {/* Team Section (configured centrally in src/lib/site-config.ts) */}
          <div className="rounded-2xl border bg-card p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" />
                <h2 className="text-lg font-extrabold">
                  {t("Nhóm Thực hiện Dự án", "Project Team")} — {SITE_CONFIG.team.groupName}
                </h2>
              </div>
              <span className="text-xs font-semibold text-primary">
                {SITE_CONFIG.team.affiliation}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {SITE_CONFIG.team.members.map((member, idx) => (
                <div key={idx} className="rounded-xl border bg-muted/30 p-4 space-y-1">
                  <p className="font-bold text-sm">{member.name}</p>
                  <p className="text-xs text-muted-foreground">{member.role}</p>
                </div>
              ))}
            </div>

            <p className="text-xs text-muted-foreground">
              {t("Giảng viên hướng dẫn:", "Faculty Advisor:")}{" "}
              <strong className="text-foreground">{SITE_CONFIG.team.advisor}</strong>
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
