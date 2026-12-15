import Link from "next/link";
import { ShieldAlert, Home, ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-foreground px-4">
      <div className="max-w-md w-full rounded-2xl border border-border bg-card p-6 sm:p-8 text-center shadow-lg space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground">
            Lỗi 404 • Không tìm thấy trang
          </p>
          <h1 className="text-xl font-bold text-foreground">
            Đường dẫn không tồn tại trong NEXUS SCADA
          </h1>
          <p className="text-sm text-muted-foreground">
            Trang hoặc mã lô bạn vừa truy cập không tồn tại hoặc đã được di chuyển.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition"
          >
            <Home className="h-3.5 w-3.5" />
            Về trang chủ
          </Link>
          <Link
            href="/environment"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Giám sát môi trường
          </Link>
        </div>
      </div>
    </div>
  );
}
