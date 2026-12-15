"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw, Home } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ScadaError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    console.error("[SCADA_BOUNDARY_ERROR]", error);
  }, [error]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl border-2 border-rose-500/40 bg-card p-6 text-center space-y-4 shadow-xl">
        <div className="h-12 w-12 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center mx-auto">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-extrabold">Không thể tải phân hệ SCADA</h2>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Đã xảy ra sự cố tạm thời khi nạp dữ liệu trạm điều khiển. Vui lòng thử tải lại hoặc quay về màn hình chính.
          </p>
        </div>
        <div className="flex items-center justify-center gap-2.5 pt-2">
          <Button onClick={reset} size="sm">
            <RotateCcw className="h-4 w-4" />
            Thử lại
          </Button>
          <Link href="/scada">
            <Button variant="outline" size="sm">
              <Home className="h-4 w-4" />
              Về SCADA
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
