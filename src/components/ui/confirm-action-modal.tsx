"use client";

import * as React from "react";
import { AlertTriangle, Loader2, ShieldAlert, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export interface DangerousActionSpec {
  title: string;
  deviceLabel: string;
  actionLabel: string;
  consequence: string;
  severity: "WARNING" | "CRITICAL";
  confirmButtonText?: string;
}

export function ConfirmActionModal({
  open,
  spec,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  spec: DangerousActionSpec | null;
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}) {
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onCancel]);

  if (!open || !spec) return null;

  const isCritical = spec.severity === "CRITICAL";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-action-title"
      className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs no-print"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className={`w-full max-w-md rounded-2xl border-2 bg-card text-card-foreground p-6 shadow-2xl space-y-4 ${
          isCritical ? "border-rose-500" : "border-amber-500"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                isCritical
                  ? "bg-rose-500/15 text-rose-500"
                  : "bg-amber-500/15 text-amber-500"
              }`}
            >
              {isCritical ? (
                <ShieldAlert className="h-5 w-5" />
              ) : (
                <AlertTriangle className="h-5 w-5" />
              )}
            </div>
            <div>
              <Badge
                variant={isCritical ? "destructive" : "warning"}
                className="mb-1 text-[10px]"
              >
                {isCritical ? "THAO TÁC RỦI RO CAO" : "XÁC NHẬN AN TOÀN OT"}
              </Badge>
              <h3 id="confirm-action-title" className="text-base font-extrabold leading-snug">
                {spec.title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            aria-label="Đóng hộp thoại xác nhận"
            onClick={onCancel}
            className="p-1 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-xl border bg-muted/40 p-3.5 text-xs space-y-2">
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">Thiết bị tác động:</span>
            <span className="font-mono font-bold text-primary text-right">{spec.deviceLabel}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">Lệnh sắp thực thi:</span>
            <span className="font-bold text-right">{spec.actionLabel}</span>
          </div>
          <div className="pt-1.5 border-t">
            <p className="font-bold text-muted-foreground mb-1">Ảnh hưởng &amp; Hậu quả kỹ thuật:</p>
            <p className={isCritical ? "text-rose-500 font-semibold leading-relaxed" : "text-amber-600 dark:text-amber-400 font-medium leading-relaxed"}>
              {spec.consequence}
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="outline" disabled={busy} onClick={onCancel}>
            Hủy bỏ
          </Button>
          <Button
            variant={isCritical ? "destructive" : "default"}
            disabled={busy}
            onClick={() => void onConfirm()}
            className="font-bold"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {spec.confirmButtonText || "Xác nhận thực thi"}
          </Button>
        </div>
      </div>
    </div>
  );
}
