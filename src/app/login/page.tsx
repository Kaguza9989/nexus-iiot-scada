"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Radio,
  Lock,
  Mail,
  ArrowRight,
  Shield,
  Wrench,
  Eye,
  Loader2,
  AlertCircle,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle, useToast } from "@/components/providers";
import { LangToggle } from "@/components/i18n-context";

const SHIFT_ACCOUNTS = [
  {
    role: "PLANT_DIRECTOR",
    title: "Giám đốc Nhà máy (Toàn quyền OT/IT)",
    name: "TS. Trần Quốc Việt",
    email: "director@nexus-iiot.vn",
    icon: Shield,
    color: "text-cyan-500 bg-cyan-500/10 border-cyan-500/30",
    desc: "Toàn quyền điều khiển thiết bị, E-STOP, tạo luật tự động hóa, tạo sự cố & xuất báo cáo ESG.",
  },
  {
    role: "CONTROL_ENGINEER",
    title: "Kỹ sư Vận hành SCADA (Điều khiển)",
    name: "KS. Lê Minh Đức",
    email: "engineer@nexus-iiot.vn",
    icon: Wrench,
    color: "text-emerald-500 bg-emerald-500/10 border-emerald-500/30",
    desc: "Bật/tắt rơ-le, chỉnh Biến tần, PID Auto, khóa LOTO, thử nghiệm sự cố & xử lý CMMS.",
  },
  {
    role: "SAFETY_AUDITOR",
    title: "Thanh tra An toàn & Môi trường (Audit)",
    name: "ThS. Đặng Hoàng Long",
    email: "auditor@nexus-iiot.vn",
    icon: ShieldCheck,
    color: "text-violet-500 bg-violet-500/10 border-violet-500/30",
    desc: "Kiểm định toàn vẹn chuỗi băm SHA-256 sổ cái QCVN & Nhật ký SOE; bị chặn 403 khi thao tác OT.",
  },
  {
    role: "VIEWER",
    title: "Nhân viên Giám sát HSE (Chỉ xem)",
    name: "Nguyễn Thị Lan Anh",
    email: "viewer@nexus-iiot.vn",
    icon: Eye,
    color: "text-amber-500 bg-amber-500/10 border-amber-500/30",
    desc: "Xem sơ đồ Digital Twin, biểu đồ dự đoán & báo cáo QCVN; bị chặn 403 nếu gửi lệnh điều khiển OT.",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [email, setEmail] = React.useState("engineer@nexus-iiot.vn");
  const [password, setPassword] = React.useState("Nexus@2026!");
  const [loading, setLoading] = React.useState(false);
  const [loadingRole, setLoadingRole] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [isDemoEntry, setIsDemoEntry] = React.useState(false);

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const demo = params.get("demo") === "1";
    setIsDemoEntry(demo);
    router.prefetch("/environment");
    if (demo) {
      router.prefetch("/scada");
      router.prefetch("/vision");
      router.prefetch("/blockchain");
      router.prefetch("/trace/VSIP-2026-001");
    }
  }, [router]);

  async function submitLogin(targetEmail: string, targetPassword: string) {
    setError(null);
    setLoading(true);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
        signal: controller.signal,
      });

      const data = (await res.json()) as {
        error?: string;
        user?: { fullName: string; role: string };
      };

      if (!res.ok || !data.user) {
        setError(data.error || "Đăng nhập thất bại.");
        setLoading(false);
        setLoadingRole(null);
        return;
      }

      toast(`Đã kết nối trạm SCADA dưới quyền ${data.user.fullName}`, "success");
      const params = new URLSearchParams(window.location.search);
      const isDemo = params.get("demo") === "1";
      const redirectParam = params.get("redirect");
      const safeRedirect =
        redirectParam && redirectParam.startsWith("/") && !redirectParam.startsWith("//")
          ? redirectParam
          : null;
      const target = isDemo
        ? "/environment?demo=1&reset=1"
        : safeRedirect || "/environment";
      router.push(target);
      setTimeout(() => {
        if (window.location.pathname === "/login") {
          window.location.assign(target);
        }
      }, 4000);
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === "AbortError";
      setError(
        isTimeout
          ? "Đăng nhập quá thời gian chờ (10s). Vui lòng thử lại."
          : "Không thể kết nối máy chủ SCADA."
      );
      setLoading(false);
      setLoadingRole(null);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="h-16 px-4 sm:px-8 border-b flex items-center justify-between bg-card/60 backdrop-blur-md">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white">
            <Radio className="h-5 w-5" />
          </div>
          <span className="font-extrabold text-lg">NEXUS SCADA</span>
        </Link>
        <div className="flex items-center gap-2">
          <LangToggle />
          <ThemeToggle />
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center p-4 sm:p-8 gap-4">
        {isDemoEntry && (
          <div className="w-full max-w-5xl rounded-2xl border-2 border-primary/40 bg-primary/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs space-y-0.5">
              <p className="font-extrabold text-primary uppercase tracking-wide">
                Chế độ Demo Mode (3–5 phút) • Tự động Reset Trạng thái Sạch
              </p>
              <p className="text-muted-foreground">
                Sau khi đăng nhập, hệ thống sẽ tự động đưa Blockchain về Toàn vẹn, xóa sự cố, đóng E-STOP và bật Simulator 1Hz trước Bước 1.
              </p>
            </div>
            <Button
              size="sm"
              disabled={loading}
              onClick={() => {
                setLoadingRole("CONTROL_ENGINEER");
                setEmail("engineer@nexus-iiot.vn");
                setPassword("Nexus@2026!");
                void submitLogin("engineer@nexus-iiot.vn", "Nexus@2026!");
              }}
              className="shrink-0 font-bold"
            >
              {loading && loadingRole === "CONTROL_ENGINEER" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              Bắt đầu Demo (Kỹ sư SCADA)
            </Button>
          </div>
        )}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          <Card className="lg:col-span-5">
            <CardHeader>
              <Badge variant="default" className="w-fit mb-2">
                OT/IT Security • Xác thực Phiên Bảo mật
              </Badge>
              <CardTitle className="text-2xl">Đăng nhập Phòng Điều khiển</CardTitle>
              <CardDescription>
                Xác thực quyền vận hành thiết bị công nghiệp & giám sát môi trường.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitLogin(email, password);
                }}
                className="space-y-4"
              >
                {error && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-500 flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase text-muted-foreground">Email</label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-muted-foreground absolute left-3.5 top-3" />
                    <Input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase text-muted-foreground">Mật khẩu</label>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-muted-foreground absolute left-3.5 top-3" />
                    <Input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>

                <Button type="submit" disabled={loading} className="w-full h-11 font-bold">
                  {loading && !loadingRole ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Đang xác thực OT...
                    </>
                  ) : (
                    <>
                      Vào Trung tâm SCADA
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7 border-primary/30">
            <CardHeader>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <Badge variant="default">Môi trường Staging / FAT</Badge>
                <span className="text-xs text-muted-foreground">
                  Mật khẩu chung: <code className="font-mono font-bold">Nexus@2026!</code>
                </span>
              </div>
              <CardTitle className="text-xl mt-1">
                Chuyển nhanh Tài khoản Trực ca (Môi trường Staging/FAT)
              </CardTitle>
              <CardDescription>
                Đăng nhập nhanh theo vai trò vận hành thực tế tại Nhà máy VSIP-02 để kiểm tra phân quyền điều khiển OT &amp; giám sát HSE.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {SHIFT_ACCOUNTS.map((acc) => {
                const Icon = acc.icon;
                const busy = loadingRole === acc.role;
                return (
                  <button
                    key={acc.role}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setLoadingRole(acc.role);
                      setEmail(acc.email);
                      setPassword("Nexus@2026!");
                      void submitLogin(acc.email, "Nexus@2026!");
                    }}
                    className="w-full text-left rounded-2xl border p-4 hover:border-primary hover:bg-accent/50 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer disabled:opacity-60"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className={`h-11 w-11 rounded-xl border flex items-center justify-center shrink-0 ${acc.color}`}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm">{acc.title}</span>
                          <Badge variant="outline" className="text-[10px] font-mono">
                            {acc.role}
                          </Badge>
                        </div>
                        <p className="text-xs font-medium text-primary mt-0.5">
                          {acc.name} ({acc.email})
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">{acc.desc}</p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-primary shrink-0">
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Đăng nhập"}
                      {!busy && <ArrowRight className="h-4 w-4" />}
                    </span>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        </motion.div>
      </main>
    </div>
  );
}
