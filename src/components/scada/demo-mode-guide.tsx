"use client";

import * as React from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  PlayCircle,
  X,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface DemoStep {
  number: number;
  title: string;
  duration: string;
  route: string;
  pillar: "AUTH" | "AIOT" | "AI" | "BLOCKCHAIN";
  summary: string;
  actionHint: string;
  onEnter?: () => void;
}

export function DemoModeGuide({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [stepIdx, setStepIdx] = React.useState(0);

  const steps: DemoStep[] = React.useMemo(
    () => [
      {
        number: 1,
        title: "Đăng nhập & Phân quyền OT/IT",
        duration: "0:00 – 0:30",
        route: "/environment",
        pillar: "AUTH",
        summary:
          "Hệ thống xác thực JWT HttpOnly Cookie theo 4 vai trò (Giám đốc, Kỹ sư SCADA, Thanh tra, Chỉ xem).",
        actionHint:
          "Chỉ Giám đốc / Kỹ sư được điều khiển thiết bị & mô phỏng sự cố; tài khoản VIEWER bị chặn HTTP 403.",
      },
      {
        number: 2,
        title: "Dữ liệu Realtime & Simulator AIoT",
        duration: "0:30 – 1:15",
        route: "/environment",
        pillar: "AIOT",
        summary:
          "Theo dõi 4 trạm cảm biến môi trường (PM2.5, CO/NH₃, Kho lạnh, Nước thải pH) đồng bộ SSE 1 giây với 3 màu QCVN.",
        actionHint:
          "Chỉ cho BGK thấy nhãn 'Dữ liệu mô phỏng (Simulator 1Hz)', nút Tắt/Bật Simulator và bộ lọc lịch sử theo thời gian.",
      },
      {
        number: 3,
        title: "Sự cố & Cảnh báo tại /environment",
        duration: "1:15 – 2:10",
        route: "/environment",
        pillar: "AIOT",
        summary:
          "Dùng trực tiếp nút 'Mô phỏng sự cố' và 'Khôi phục bình thường' ngay trên /environment (gọi /api/control/fault-inject).",
        actionHint:
          "1) Bấm 'Mô phỏng sự cố' và xác nhận trên modal → xem chỉ số chuyển Đỏ & quạt FAN-01 tự bật.\n2) Sau khi ARIA phân tích, bấm 'Khôi phục bình thường' để đưa hệ thống về trạng thái xanh.",
      },
      {
        number: 4,
        title: "AI Phân tích (ARIA + Vision + Anomaly)",
        duration: "2:10 – 3:05",
        route: "/vision",
        pillar: "AI",
        summary:
          "Trợ lý ARIA đọc dữ liệu thật giải thích nguyên nhân & chặn lệnh nguy hiểm; kết hợp Thị giác AI (PPE/QC) & Anomaly Z-Score.",
        actionHint:
          "Bấm biểu tượng ARIA góc dưới phải hỏi: 'Phân tích tình trạng nhà máy' hoặc thử lệnh tắt máy để thấy bước xác nhận an toàn.",
        onEnter: () => {
          window.dispatchEvent(new CustomEvent("nexus-open-aria"));
        },
      },
      {
        number: 5,
        title: "Điều khiển Digital Twin IIoT & DVR",
        duration: "3:05 – 3:45",
        route: "/scada",
        pillar: "AIOT",
        summary:
          "Sơ đồ P&ID tương tác theo RPM/áp suất, Vòng kín PID Auto, Khóa LOTO, E-STOP 2 bước và Hộp đen DVR tua lại 120s.",
        actionHint:
          "Bấm trực tiếp vào Bồn Thanh trùng hoặc Động cơ MTR-01 để mở Drawer điều khiển và thử nút REPLAY trên thanh DVR.",
      },
      {
        number: 6,
        title: "Blockchain Chống sửa trộm (/blockchain)",
        duration: "3:45 – 4:30",
        route: "/blockchain",
        pillar: "BLOCKCHAIN",
        summary:
          "Ghi nhận khối QCVN mới, kiểm chứng Merkle Root + SHA-256, giả lập sửa trộm DB để phát hiện sai lệch tức thì và khôi phục.",
        actionHint:
          "Bấm 'Ghi nhận Khối Quan trắc QCVN' → bấm 'Giả lập sửa trộm DB' (báo Đỏ) → bấm 'Khôi phục Block' (trở lại Xanh 100%).",
      },
      {
        number: 7,
        title: "Tra cứu Công khai QR (/trace/VSIP-2026-001)",
        duration: "4:30 – 5:00",
        route: "/trace/VSIP-2026-001",
        pillar: "BLOCKCHAIN",
        summary:
          "Cổng truy xuất công khai Read-Only cho khách hàng & cơ quan quản lý: hành trình lô HACCP, dữ liệu môi trường kèm Hash & mã QR.",
        actionHint:
          "Kiểm tra nhãn 'Toàn vẹn • Read-Only' và danh sách thông số môi trường niêm phong SHA-256.",
      },
    ],
    []
  );

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const current = steps[stepIdx]!;

  function goToStep(idx: number) {
    const target = steps[idx];
    if (!target) return;
    setStepIdx(idx);
    if (pathname !== target.route) {
      router.push(target.route);
    }
    target.onEnter?.();
  }

  return (
    <aside
      role="region"
      aria-label="Hướng dẫn Demo Mode Bảng D"
      className="fixed bottom-4 left-4 z-[70] w-[calc(100vw-2rem)] sm:w-[410px] rounded-2xl border-2 border-primary/50 bg-card/95 text-card-foreground backdrop-blur-xl shadow-2xl p-4 space-y-3 no-print"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <Badge variant="default" className="text-[10px]">
              <PlayCircle className="h-3 w-3" />
              DEMO MODE • {current.duration}
            </Badge>
            <Badge variant="outline" className="text-[10px] font-mono">
              Bước {current.number}/{steps.length}
            </Badge>
          </div>
          <h3 className="font-extrabold text-sm mt-1.5">{current.title}</h3>
        </div>
        <button
          type="button"
          aria-label="Đóng hướng dẫn Demo Mode"
          onClick={onClose}
          className="p-1.5 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Step progress dots */}
      <div className="flex items-center gap-1">
        {steps.map((s, idx) => (
          <button
            key={s.number}
            type="button"
            title={`Bước ${s.number}: ${s.title}`}
            onClick={() => goToStep(idx)}
            className={`h-2 flex-1 rounded-full transition cursor-pointer ${
              idx === stepIdx
                ? "bg-primary"
                : idx < stepIdx
                ? "bg-emerald-500/70"
                : "bg-muted"
            }`}
          />
        ))}
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed">{current.summary}</p>

      <div className="rounded-xl border bg-muted/40 p-3 text-xs space-y-1">
        <p className="font-bold text-primary flex items-center gap-1">
          <Sparkles className="h-3.5 w-3.5" />
          Thao tác trình diễn:
        </p>
        <p className="whitespace-pre-line leading-relaxed">{current.actionHint}</p>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            disabled={stepIdx === 0}
            onClick={() => goToStep(stepIdx - 1)}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Trước
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={stepIdx === steps.length - 1}
            onClick={() => goToStep(stepIdx + 1)}
          >
            Tiếp
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        <Button
          size="sm"
          onClick={() => {
            if (pathname !== current.route) {
              router.push(current.route);
            }
            current.onEnter?.();
          }}
        >
          {pathname === current.route ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" />
              Đang ở trang này
            </>
          ) : (
            <>
              Đi tới bước {current.number}
              <ArrowRight className="h-3.5 w-3.5" />
            </>
          )}
        </Button>
      </div>
    </aside>
  );
}
