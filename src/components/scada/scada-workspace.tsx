"use client";

import * as React from "react";
import Link from "next/link";
import {
  Power,
  OctagonAlert,
  Flame,
  Wind,
  Activity,
  RotateCcw,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Cpu,
  Sliders,
  Wrench,
  FlaskConical,
  Zap,
  ShieldOff,
  Unlock,
  History,
  Play,
  Pause,
  Gauge,
  Sparkles,
  Map,
  Layers,
  RefreshCw,
} from "lucide-react";
import type { DeviceSnapshotItem, PlantSnapshot } from "@/server/engine/plant-engine";
import type { SessionPayload } from "@/lib/auth";
import { METRIC_DISPLAY, formatVnd } from "@/lib/utils";
import { IndustrialAudio } from "@/lib/alarm-sound";
import { DigitalTwinPid } from "@/components/scada/digital-twin-pid";
import { FactoryFloorMap } from "@/components/scada/factory-floor-map";
import { DeviceControlDrawer } from "@/components/scada/device-control-drawer";
import { WhatIfSandbox } from "@/components/scada/what-if-sandbox";
import { useTelemetryStream } from "@/components/scada/telemetry-stream-context";
import {
  ConfirmActionModal,
  type DangerousActionSpec,
} from "@/components/ui/confirm-action-modal";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/providers";

export function ScadaWorkspaceClient({
  initialSnapshot,
  session,
}: {
  initialSnapshot: PlantSnapshot;
  session: SessionPayload;
}) {
  const { toast } = useToast();
  const {
    snapshot: streamSnapshot,
    status: streamStatus,
    reconnectNow,
    pushSnapshot,
  } = useTelemetryStream();
  const [snapshot, setSnapshot] = React.useState<PlantSnapshot>(
    streamSnapshot ?? initialSnapshot
  );

  const [eStopModalOpen, setEStopModalOpen] = React.useState(false);
  const [eStopConfirmInput, setEStopConfirmInput] = React.useState("");
  const [busyAction, setBusyAction] = React.useState(false);
  const [creatingCmms, setCreatingCmms] = React.useState(false);
  const [lotoModalDevice, setLotoModalDevice] = React.useState<DeviceSnapshotItem | null>(null);
  const [lotoReasonInput, setLotoReasonInput] = React.useState("Bảo trì cơ điện / Cô lập an toàn");
  const [pendingConfirm, setPendingConfirm] = React.useState<{
    spec: DangerousActionSpec;
    run: () => Promise<void>;
  } | null>(null);

  // V4.0 Deck Tabs
  const [activeDeckTab, setActiveDeckTab] = React.useState<"CONTROL" | "PID" | "WHATIF">("CONTROL");

  // V5.0 View Switcher + Quick Device Drawer + Wallboard listener
  const [canvasView, setCanvasView] = React.useState<"PID" | "FLOOR">("PID");
  const [selectedDeviceCode, setSelectedDeviceCode] = React.useState<string | null>(null);
  const [wallboardMode, setWallboardMode] = React.useState(false);

  // V4.0 Historian DVR Playback State
  const [dvrMode, setDvrMode] = React.useState<"LIVE" | "REPLAY">("LIVE");
  const [dvrFrames, setDvrFrames] = React.useState<PlantSnapshot[]>([]);
  const [dvrIndex, setDvrIndex] = React.useState(0);
  const [dvrPlaying, setDvrPlaying] = React.useState(false);
  const [dvrSpeed, setDvrSpeed] = React.useState<0.5 | 1 | 2>(1);

  // V4.0 PID Form State
  const [pidEnabled, setPidEnabled] = React.useState(initialSnapshot.pid?.enabled ?? false);
  const [pidSetpoint, setPidSetpoint] = React.useState(initialSnapshot.pid?.setpointTempC ?? 60);
  const [pidKp, setPidKp] = React.useState(initialSnapshot.pid?.kp ?? 2.8);
  const [pidKi, setPidKi] = React.useState(initialSnapshot.pid?.ki ?? 0.35);
  const [pidKd, setPidKd] = React.useState(initialSnapshot.pid?.kd ?? 0.9);
  const [pidSaving, setPidSaving] = React.useState(false);

  const canControl = session.role === "PLANT_DIRECTOR" || session.role === "CONTROL_ENGINEER";

  const motor = snapshot.devices.find((d) => d.deviceCode === "MTR-01");
  const pump = snapshot.devices.find((d) => d.deviceCode === "PMP-01");
  const valve = snapshot.devices.find((d) => d.deviceCode === "VLV-01");
  const fan = snapshot.devices.find((d) => d.deviceCode === "FAN-01");
  const gas = snapshot.devices.find((d) => d.deviceCode === "ENV-GAS");

  const motorTemp = motor?.metrics.temperatureC ?? 0;
  const motorStopped = !motor?.controlState.powerOn;
  const gasSafe = (gas?.metrics.coPpm ?? 0) <= 30 && (gas?.metrics.nh3Ppm ?? 0) <= 25;
  const isInterlockLatchedSafe =
    Boolean(snapshot.lastInterlockMessage) &&
    motorStopped &&
    motorTemp < 75 &&
    gasSafe;

  const [freqSlider, setFreqSlider] = React.useState(motor?.controlState.frequencyHz ?? 42);
  const [valveSlider, setValveSlider] = React.useState(valve?.controlState.valvePercent ?? 35);
  const isDraggingFreqRef = React.useRef(false);
  const isDraggingValveRef = React.useRef(false);
  const lastPidSigRef = React.useRef(
    initialSnapshot.pid
      ? `${initialSnapshot.pid.enabled}|${initialSnapshot.pid.setpointTempC}|${initialSnapshot.pid.kp}|${initialSnapshot.pid.ki}|${initialSnapshot.pid.kd}`
      : ""
  );

  const syncSlidersFromSnapshot = React.useCallback((snap: PlantSnapshot) => {
    const nextMotor = snap.devices.find((d) => d.deviceCode === "MTR-01");
    const nextValve = snap.devices.find((d) => d.deviceCode === "VLV-01");
    if (!isDraggingFreqRef.current && nextMotor?.controlState.frequencyHz !== undefined) {
      setFreqSlider(nextMotor.controlState.frequencyHz);
    }
    if (!isDraggingValveRef.current && nextValve?.controlState.valvePercent !== undefined) {
      setValveSlider(nextValve.controlState.valvePercent);
    }
    if (snap.pid) {
      const sig = `${snap.pid.enabled}|${snap.pid.setpointTempC}|${snap.pid.kp}|${snap.pid.ki}|${snap.pid.kd}`;
      if (sig !== lastPidSigRef.current) {
        lastPidSigRef.current = sig;
        setPidEnabled(snap.pid.enabled);
        setPidSetpoint(snap.pid.setpointTempC);
        setPidKp(snap.pid.kp);
        setPidKi(snap.pid.ki);
        setPidKd(snap.pid.kd);
      }
    }
  }, []);

  const lastAlarmIdRef = React.useRef<string | null>(initialSnapshot.activeAlarms[0]?.id ?? null);

  React.useEffect(() => {
    if (!streamSnapshot) return;
    setSnapshot(streamSnapshot);
    syncSlidersFromSnapshot(streamSnapshot);

    const latestAlarm = streamSnapshot.activeAlarms[0];
    if (
      latestAlarm &&
      latestAlarm.status === "UNACK" &&
      latestAlarm.severity === "CRITICAL" &&
      latestAlarm.id !== lastAlarmIdRef.current
    ) {
      lastAlarmIdRef.current = latestAlarm.id;
      IndustrialAudio.playAlarmBeep();
    }
  }, [streamSnapshot, syncSlidersFromSnapshot]);

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const devParam = params.get("device");
    if (devParam) setSelectedDeviceCode(devParam);

    const onSelectDev = (e: Event) => {
      const code = (e as CustomEvent<string>).detail;
      if (code) setSelectedDeviceCode(code);
    };
    const onWallboard = (e: Event) => {
      setWallboardMode(Boolean((e as CustomEvent<boolean>).detail));
    };
    window.addEventListener("nexus-select-device", onSelectDev);
    window.addEventListener("nexus-wallboard-change", onWallboard);
    return () => {
      window.removeEventListener("nexus-select-device", onSelectDev);
      window.removeEventListener("nexus-wallboard-change", onWallboard);
    };
  }, []);

  React.useEffect(() => {
    if (dvrMode !== "REPLAY" || !dvrPlaying || dvrFrames.length === 0) return;
    const intervalMs = dvrSpeed === 2 ? 500 : dvrSpeed === 0.5 ? 2000 : 1000;
    const id = setInterval(() => {
      setDvrIndex((prev) => {
        if (prev >= dvrFrames.length - 1) {
          setDvrPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => clearInterval(id);
  }, [dvrMode, dvrPlaying, dvrSpeed, dvrFrames.length]);

  async function enterDvrReplay() {
    const res = await fetch("/api/telemetry/history");
    if (!res.ok) {
      toast("Không thể tải bộ đệm hộp đen DVR.", "warning");
      return;
    }
    const json = (await res.json()) as { snapshots?: PlantSnapshot[] };
    const frames = json.snapshots ?? [];
    if (frames.length === 0) {
      toast("Chưa có dữ liệu lịch sử trong bộ đệm DVR.", "info");
      return;
    }
    setDvrFrames(frames);
    setDvrIndex(Math.max(0, frames.length - 15));
    setDvrMode("REPLAY");
    setDvrPlaying(false);
  }

  async function applyPidConfig(nextEnabled?: boolean) {
    if (!canControl) {
      toast("Vai trò hiện tại không có quyền cấu hình vòng kín PID.", "warning");
      return;
    }
    setPidSaving(true);
    try {
      const enabledToSend = nextEnabled !== undefined ? nextEnabled : pidEnabled;
      const res = await fetch("/api/control/pid", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: enabledToSend,
          setpointTempC: Number(pidSetpoint),
          kp: Number(pidKp),
          ki: Number(pidKi),
          kd: Number(pidKd),
        }),
      });
      const json = (await res.json()) as { pid?: PlantSnapshot["pid"]; error?: string };
      if (!res.ok) {
        toast(json.error || "Không thể cập nhật thông số PID.", "warning");
        return;
      }
      setPidEnabled(enabledToSend);
      toast(
        enabledToSend
          ? `Đã kích hoạt vòng kín PID Auto (SP = ${pidSetpoint}°C, Kp=${pidKp}, Ki=${pidKi}, Kd=${pidKd})`
          : "Đã chuyển sang chế độ điều khiển Van thủ công (MANUAL).",
        "success"
      );
    } finally {
      setPidSaving(false);
    }
  }

  const displayedSnapshot =
    dvrMode === "REPLAY" && dvrFrames[dvrIndex] ? dvrFrames[dvrIndex] : snapshot;

  const executeDeviceCommand = React.useCallback(
    async (payload: {
      deviceCode: "MTR-01" | "PMP-01" | "VLV-01" | "FAN-01";
      powerOn?: boolean;
      frequencyHz?: number;
      valvePercent?: number;
      fanSpeed?: number;
      confirmRiskAck?: boolean;
    }) => {
      IndustrialAudio.playCommandClick();
      setBusyAction(true);
      try {
        const res = await fetch("/api/control/command", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = (await res.json()) as { error?: string; snapshot?: PlantSnapshot };
        if (!res.ok) {
          toast(json.error || "Không thể gửi lệnh.", "warning");
          return;
        }
        if (json.snapshot) {
          setSnapshot(json.snapshot);
          pushSnapshot(json.snapshot);
          syncSlidersFromSnapshot(json.snapshot);
        }
        toast(`Đã thực thi lệnh điều khiển trên ${payload.deviceCode}`, "success");
      } finally {
        setBusyAction(false);
      }
    },
    [pushSnapshot, syncSlidersFromSnapshot, toast]
  );

  async function sendDeviceCommand(payload: {
    deviceCode: "MTR-01" | "PMP-01" | "VLV-01" | "FAN-01";
    powerOn?: boolean;
    frequencyHz?: number;
    valvePercent?: number;
    fanSpeed?: number;
    confirmRiskAck?: boolean;
  }) {
    if (!canControl) {
      toast("Tài khoản hiện tại chỉ được giám sát, không có quyền gửi lệnh OT.", "warning");
      return;
    }

    const batchWarn = snapshot.activeBatch
      ? ` Lưu ý: Mẻ sản xuất ${snapshot.activeBatch.batchCode} (${snapshot.activeBatch.recipeName}) đang chạy!`
      : "";

    if (payload.powerOn === false && (payload.deviceCode === "MTR-01" || payload.deviceCode === "PMP-01")) {
      const targetName =
        payload.deviceCode === "MTR-01"
          ? "MTR-01 — Động cơ Chính & Biến tần"
          : "PMP-01 — Bơm Cao áp & Bồn Áp suất";
      setPendingConfirm({
        spec: {
          title: `Xác nhận Dừng ${payload.deviceCode}`,
          deviceLabel: targetName,
          actionLabel: "Ngắt nguồn / Dừng chạy thiết bị",
          consequence:
            payload.deviceCode === "MTR-01"
              ? `Động cơ chính sẽ ngắt truyền động về 0 RPM, làm gián đoạn quá trình khuấy/truyền động.${batchWarn}`
              : `Bơm áp suất sẽ ngừng cấp lưu lượng thanh trùng (0 L/phút), có thể làm sụt áp bồn chứa.${batchWarn}`,
          severity: snapshot.activeBatch ? "CRITICAL" : "WARNING",
          confirmButtonText: `Xác nhận Dừng ${payload.deviceCode}`,
        },
        run: () => executeDeviceCommand({ ...payload, confirmRiskAck: true }),
      });
      return;
    }

    if (payload.deviceCode === "MTR-01" && (payload.frequencyHz ?? 0) >= 52) {
      setPendingConfirm({
        spec: {
          title: "Xác nhận Chạy Tần số Cao (>= 52 Hz)",
          deviceLabel: "MTR-01 — Động cơ Chính & Biến tần",
          actionLabel: `Đặt biến tần lên ${payload.frequencyHz} Hz`,
          consequence:
            "Vận hành vùng tải cao làm tăng dòng điện, độ rung vòng bi và sinh nhiệt nhanh. Có thể kích hoạt Auto-Interlock nếu vượt 95°C.",
          severity: "WARNING",
          confirmButtonText: `Áp dụng ${payload.frequencyHz} Hz`,
        },
        run: () => executeDeviceCommand({ ...payload, confirmRiskAck: true }),
      });
      return;
    }

    if (
      payload.deviceCode === "VLV-01" &&
      payload.valvePercent !== undefined &&
      payload.valvePercent <= 15 &&
      motorTemp >= 75
    ) {
      setPendingConfirm({
        spec: {
          title: "Cảnh báo Đóng Van Giải nhiệt khi Động cơ Nóng",
          deviceLabel: "VLV-01 — Van Xả & Làm mát Điện từ",
          actionLabel: `Giảm độ mở van xuống ${payload.valvePercent}%`,
          consequence: `Động cơ MTR-01 đang ở ${motorTemp.toFixed(1)}°C. Đóng van làm mát xuống ≤15% có thể gây quá nhiệt và sập liên động.`,
          severity: "CRITICAL",
          confirmButtonText: "Vẫn đóng Van",
        },
        run: () => executeDeviceCommand({ ...payload, confirmRiskAck: true }),
      });
      return;
    }

    await executeDeviceCommand(payload);
  }

  const executeFaultInject = React.useCallback(
    async (
      faultType: "MOTOR_JAM_OVERHEAT" | "TOXIC_GAS_LEAK" | "BEARING_DEGRADATION" | "CLEAR_FAULTS",
      confirmRiskAck = false
    ) => {
      setBusyAction(true);
      try {
        const res = await fetch("/api/control/fault-inject", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ faultType, confirmRiskAck }),
        });
        const json = (await res.json()) as {
          error?: string;
          interlockTriggered?: boolean;
          interlockLatencyMs?: number;
          actionsTaken?: string[];
          snapshot?: PlantSnapshot;
        };
        if (!res.ok) {
          toast(json.error || "Lỗi kích hoạt kịch bản kiểm thử liên động.", "warning");
          return;
        }
        if (json.snapshot) {
          setSnapshot(json.snapshot);
          pushSnapshot(json.snapshot);
          syncSlidersFromSnapshot(json.snapshot);
        }

        if (faultType === "CLEAR_FAULTS") {
          toast("Đã khôi phục toàn bộ nhà máy về trạng thái vận hành bình thường!", "success");
        } else if (json.interlockTriggered) {
          IndustrialAudio.playAlarmBeep();
          toast(
            `AUTO-INTERLOCK KÍCH HOẠT TRONG ${json.interlockLatencyMs}ms: ${(json.actionsTaken || []).join("; ")}`,
            "warning"
          );
        } else {
          toast(`Đã kích hoạt kịch bản kiểm thử ${faultType} để theo dõi bảo trì dự đoán.`, "info");
        }
      } finally {
        setBusyAction(false);
      }
    },
    [pushSnapshot, syncSlidersFromSnapshot, toast]
  );

  async function injectFault(
    faultType: "MOTOR_JAM_OVERHEAT" | "TOXIC_GAS_LEAK" | "BEARING_DEGRADATION" | "CLEAR_FAULTS"
  ) {
    if (!canControl) {
      toast("Tài khoản hiện tại không được kích hoạt sự cố thử nghiệm.", "warning");
      return;
    }

    if (faultType === "CLEAR_FAULTS") {
      await executeFaultInject("CLEAR_FAULTS", true);
      return;
    }

    const scenarioMeta: Record<
      "MOTOR_JAM_OVERHEAT" | "TOXIC_GAS_LEAK" | "BEARING_DEGRADATION",
      DangerousActionSpec
    > = {
      MOTOR_JAM_OVERHEAT: {
        title: "Diễn tập Sự cố Quá nhiệt Động cơ (>95°C)",
        deviceLabel: "MTR-01 & VLV-01 (Phân khu A)",
        actionLabel: "Bơm sự cố kẹt trục / quá nhiệt 99.4°C",
        consequence:
          "Sẽ kích hoạt Auto-Interlock ngắt động cơ MTR-01, mở Van VLV-01 100%, phát còi cảnh báo CRITICAL và tạo phiếu bảo trì khẩn CMMS.",
        severity: "CRITICAL",
        confirmButtonText: "Kích hoạt Diễn tập Quá nhiệt",
      },
      TOXIC_GAS_LEAK: {
        title: "Diễn tập Rò rỉ Khí độc CO / NH₃",
        deviceLabel: "ENV-GAS & FAN-01",
        actionLabel: "Bơm sự cố CO > 58 ppm / NH₃ > 34 ppm",
        consequence:
          "Sẽ kích hoạt báo động khí độc vượt ngưỡng QCVN, tự động bật Quạt hút FAN-01 100% công suất và ghi nhận chuỗi sự kiện SOE.",
        severity: "CRITICAL",
        confirmButtonText: "Kích hoạt Diễn tập Khí độc",
      },
      BEARING_DEGRADATION: {
        title: "Diễn tập Suy giảm Vòng bi (ISO 10816)",
        deviceLabel: "MTR-01 (Trục truyền động)",
        actionLabel: "Tăng độ rung giả lập lên 7.4 mm/s",
        consequence:
          "Thiết bị sẽ chuyển trạng thái WARNING/FAULT để kiểm chứng thuật toán chẩn đoán Predictive AI và cảnh báo bảo trì sớm.",
        severity: "WARNING",
        confirmButtonText: "Kích hoạt Diễn tập Rung động",
      },
    };

    setPendingConfirm({
      spec: scenarioMeta[faultType],
      run: () => executeFaultInject(faultType, true),
    });
  }

  async function handleQuickCmmsFromInterlock() {
    if (!canControl) {
      toast("Tài khoản VIEWER không được tạo phiếu CMMS.", "warning");
      return;
    }
    setCreatingCmms(true);
    try {
      const res = await fetch("/api/cmms/work-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceCode: "MTR-01",
          title: "Kiểm tra khẩn sự cố kích hoạt Auto-Interlock tại VSIP-02",
          rootCause: snapshot.lastInterlockMessage || "Sự cố quá tải / khóa liên động dây chuyền A",
          spareParts: "Vòng bi SKF 6308, Cảm biến PT100, Mỡ chịu nhiệt",
          priority: "URGENT",
          source: "AUTO_INTERLOCK",
        }),
      });
      if (res.ok) {
        toast("Đã tạo Phiếu Bảo Trì Khẩn trong phân hệ CMMS!", "success");
      }
    } finally {
      setCreatingCmms(false);
    }
  }

  async function handleLotoToggle(device: DeviceSnapshotItem, lock: boolean, reason?: string) {
    if (!canControl) {
      toast("Tài khoản VIEWER không có quyền thao tác khóa LOTO.", "warning");
      return;
    }
    setBusyAction(true);
    try {
      const res = await fetch("/api/control/loto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceCode: device.deviceCode,
          lotoLocked: lock,
          reason,
        }),
      });
      const json = (await res.json()) as { error?: string; device?: DeviceSnapshotItem };
      if (!res.ok) {
        toast(json.error || "Không thể cập nhật trạng thái LOTO.", "warning");
        return;
      }
      setLotoModalDevice(null);
      toast(
        lock
          ? `Đã Khóa An toàn Bảo trì LOTO trên ${device.deviceCode}!`
          : `Đã gỡ khóa LOTO trên ${device.deviceCode}.`,
        lock ? "warning" : "success"
      );
    } finally {
      setBusyAction(false);
    }
  }

  async function handleEStop(action: "TRIGGER" | "RESET") {
    setBusyAction(true);
    try {
      const res = await fetch("/api/control/estop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          confirmationCode: action === "TRIGGER" ? eStopConfirmInput : "RESET",
        }),
      });
      const json = (await res.json()) as { error?: string; snapshot?: PlantSnapshot };
      if (!res.ok) {
        toast(json.error || "Xác nhận E-STOP không thành công.", "warning");
        return;
      }
      if (json.snapshot) {
        setSnapshot(json.snapshot);
        syncSlidersFromSnapshot(json.snapshot);
      }
      setEStopModalOpen(false);
      setEStopConfirmInput("");
      if (action === "TRIGGER") {
        IndustrialAudio.playAlarmBeep();
        toast("ĐÃ KÍCH HOẠT E-STOP TOÀN PHÂN KHU A!", "warning");
      } else {
        toast("Đã Reset trạng thái E-STOP. Có thể khởi động lại thiết bị.", "success");
      }
    } finally {
      setBusyAction(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Status & Live Energy Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            {streamStatus === "LIVE" ? (
              <Badge variant="success">
                <span className="h-2 w-2 rounded-full bg-current animate-pulse" />
                SSE STREAMING 1s
              </Badge>
            ) : (
              <button
                type="button"
                onClick={reconnectNow}
                className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-xs font-bold text-rose-500 hover:bg-rose-500/25 cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${streamStatus === "RECONNECTING" ? "animate-spin" : ""}`} />
                {streamStatus === "DISCONNECTED"
                  ? "MẤT KẾT NỐI • BẤM THỬ LẠI"
                  : "ĐANG KẾT NỐI LẠI..."}
              </button>
            )}
            <Badge variant="default">
              Mạng Điều khiển Phân tán OT/IIoT • VSIP-02
            </Badge>
            <Badge variant="outline" className="font-mono text-[11px]">
              <Zap className="h-3 w-3 text-amber-400" />
              {snapshot.energy.totalKw} kW • Cos φ: {snapshot.energy.powerFactor} •{" "}
              {formatVnd(snapshot.energy.estimatedCostVnd)}
            </Badge>
            {snapshot.lastInterlockLatencyMs !== null && (
              <Badge variant="destructive">
                Khóa Liên động phản hồi: {snapshot.lastInterlockLatencyMs}ms (&lt;500ms)
              </Badge>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight">
            Trung tâm Điều hành SCADA &amp; Digital Twin
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!canControl && (
            <Badge variant="warning" className="px-3 py-1.5">
              <Lock className="h-3.5 w-3.5" />
              Chế độ VIEWER (Chỉ giám sát)
            </Badge>
          )}
          <Link href="/mes">
            <Button variant="outline" size="sm">
              <FlaskConical className="h-4 w-4 text-cyan-500" />
              Chạy Mẻ Sản Xuất (MES)
            </Button>
          </Link>
          {snapshot.eStopActive ? (
            <Button
              variant="outline"
              disabled={!canControl || busyAction}
              onClick={() => void handleEStop("RESET")}
              className="border-emerald-500 text-emerald-500 font-bold"
            >
              <RotateCcw className="h-4 w-4" />
              Reset E-STOP
            </Button>
          ) : (
            <Button
              variant="destructive"
              disabled={!canControl || busyAction}
              onClick={() => setEStopModalOpen(true)}
              className="font-extrabold shadow-lg shadow-rose-600/30"
            >
              <OctagonAlert className="h-4 w-4" />
              DỪNG KHẨN CẤP (E-STOP)
            </Button>
          )}
        </div>
      </div>

      {/* Live MES Active Batch Bar (if running) */}
      {snapshot.activeBatch && (
        <div className="rounded-2xl border border-cyan-500/40 bg-cyan-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 flex-1">
            <div className="flex items-center gap-2">
              <Badge variant="default">MES ĐANG CHẠY: {snapshot.activeBatch.batchCode}</Badge>
              <span className="text-xs font-bold">{snapshot.activeBatch.recipeName}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Giai đoạn: <strong className="text-foreground">{snapshot.activeBatch.currentStageName}</strong> —{" "}
              {snapshot.activeBatch.stageDescription}
            </p>
            <div className="w-full h-2 rounded-full bg-background/80 overflow-hidden mt-1">
              <div
                className="h-full bg-cyan-500 transition-all duration-500"
                style={{ width: `${snapshot.activeBatch.progressPct}%` }}
              />
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="font-mono font-extrabold text-lg text-cyan-400">
              {snapshot.activeBatch.progressPct}%
            </span>
            <Link href="/mes">
              <Button size="sm" variant="outline">
                Chi tiết MES
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* Auto-Interlock Banner (Distinguishes Active Fault vs PLC Latched Safe State) */}
      {snapshot.lastInterlockMessage && (
        <div
          className={`rounded-2xl border-2 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isInterlockLatchedSafe
              ? "border-amber-500/60 bg-amber-500/10"
              : "border-rose-500/60 bg-rose-500/10"
          }`}
        >
          <div className="flex items-start gap-3">
            {isInterlockLatchedSafe ? (
              <CheckCircle2 className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-rose-500 shrink-0 mt-0.5 animate-bounce" />
            )}
            <div className="text-xs sm:text-sm">
              {isInterlockLatchedSafe ? (
                <>
                  <p className="font-extrabold text-amber-500">
                    AUTO-INTERLOCK LATCHED (ĐÃ CẮT TẢI AN TOÀN) — Phản hồi {snapshot.lastInterlockLatencyMs}ms
                  </p>
                  <p className="text-muted-foreground mt-0.5">
                    Nhiệt độ đã hạ về ngưỡng an toàn ({motorTemp.toFixed(1)}°C, {motor?.metrics.rpm ?? 0} RPM,{" "}
                    {motor?.metrics.currentAmp ?? 0}A), chờ Kỹ sư xác nhận Khôi phục hệ thống.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-extrabold text-rose-500">
                    AUTO-INTERLOCK ĐANG CAN THIỆP ({snapshot.lastInterlockLatencyMs}ms &lt; 500ms)
                  </p>
                  <p className="text-muted-foreground mt-0.5">{snapshot.lastInterlockMessage}</p>
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm"
              variant="outline"
              disabled={!canControl || creatingCmms}
              onClick={() => void handleQuickCmmsFromInterlock()}
            >
              <Wrench className="h-3.5 w-3.5" />
              Tạo Phiếu CMMS
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!canControl || busyAction}
              onClick={() => void injectFault("CLEAR_FAULTS")}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Khôi phục hệ thống
            </Button>
          </div>
        </div>
      )}

      {/* V4.0 Historian DVR Playback Strip */}
      <div className="rounded-2xl border bg-card/80 px-4 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <History className="h-4 w-4 text-cyan-500" />
          <span className="text-xs font-extrabold uppercase tracking-wide">
            Hộp đen DVR (Tua lại Sự cố 120s)
          </span>
          <div className="inline-flex rounded-lg border p-0.5 bg-muted/40">
            <button
              type="button"
              onClick={() => {
                setDvrMode("LIVE");
                setDvrPlaying(false);
              }}
              className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer transition ${
                dvrMode === "LIVE" ? "bg-emerald-500 text-slate-950" : "text-muted-foreground"
              }`}
            >
              ● LIVE
            </button>
            <button
              type="button"
              onClick={() => void enterDvrReplay()}
              className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer transition ${
                dvrMode === "REPLAY" ? "bg-amber-500 text-slate-950" : "text-muted-foreground"
              }`}
            >
              ⏪ REPLAY
            </button>
          </div>
          {dvrMode === "REPLAY" && (
            <Badge variant="warning" className="font-mono text-[11px]">
              Khung hình {dvrIndex + 1}/{dvrFrames.length} •{" "}
              {new Date(displayedSnapshot.timestamp).toLocaleTimeString("vi-VN")}
            </Badge>
          )}
        </div>

        {dvrMode === "REPLAY" ? (
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDvrPlaying((p) => !p)}
            >
              {dvrPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </Button>
            <input
              type="range"
              min={0}
              max={Math.max(0, dvrFrames.length - 1)}
              value={dvrIndex}
              onChange={(e) => {
                setDvrPlaying(false);
                setDvrIndex(Number(e.target.value));
              }}
              className="flex-1 accent-amber-500 cursor-pointer"
            />
            <div className="flex items-center gap-1">
              {([0.5, 1, 2] as const).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setDvrSpeed(sp)}
                  className={`px-2 py-1 rounded border text-[11px] font-mono font-bold cursor-pointer ${
                    dvrSpeed === sp ? "bg-primary text-primary-foreground border-primary" : "text-muted-foreground"
                  }`}
                >
                  {sp}x
                </button>
              ))}
            </div>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">
            Đang ghi vòng đệm 1Hz • Bấm <strong>REPLAY</strong> để tua lại trạng thái P&amp;ID trước sự cố
          </span>
        )}
      </div>

      {/* V5.0 Wallboard Live KPI Ribbon */}
      {wallboardMode && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="rounded-2xl border border-emerald-500/30 bg-slate-950/90 p-3.5 glow-emerald">
            <span className="text-[11px] text-slate-400 font-semibold">Khả dụng Ca (OEE A)</span>
            <p className="text-2xl font-extrabold font-mono tabular-nums text-emerald-400 mt-0.5">
              {snapshot.shiftAvailabilityPct}%
            </p>
          </div>
          <div className="rounded-2xl border border-cyan-500/30 bg-slate-950/90 p-3.5 glow-cyan">
            <span className="text-[11px] text-slate-400 font-semibold">Tổng Tải Nhà máy</span>
            <p className="text-2xl font-extrabold font-mono tabular-nums text-cyan-400 mt-0.5">
              {snapshot.energy.totalKw} kW
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3.5">
            <span className="text-[11px] text-slate-400 font-semibold">Động cơ MTR-01</span>
            <p className="text-2xl font-extrabold font-mono tabular-nums text-amber-400 mt-0.5">
              {motorTemp.toFixed(1)}°C • {motor?.metrics.rpm ?? 0} RPM
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3.5">
            <span className="text-[11px] text-slate-400 font-semibold">Kho lạnh VSIP-02</span>
            <p className="text-2xl font-extrabold font-mono tabular-nums text-sky-400 mt-0.5">
              {(snapshot.devices.find((d) => d.deviceCode === "ENV-COLD")?.metrics.temperatureC ?? -18.6).toFixed(1)}°C
            </p>
          </div>
          <div className={`rounded-2xl border p-3.5 ${snapshot.activeAlarms.length > 0 ? "border-rose-500/50 bg-rose-950/40 glow-rose" : "border-slate-800 bg-slate-950/90"}`}>
            <span className="text-[11px] text-slate-400 font-semibold">Cảnh báo ISA-18.2</span>
            <p className={`text-2xl font-extrabold font-mono tabular-nums mt-0.5 ${snapshot.activeAlarms.length > 0 ? "text-rose-400" : "text-emerald-400"}`}>
              {snapshot.activeAlarms.length} Mở
            </p>
          </div>
        </div>
      )}

      {/* V5.0 View Switcher (P&ID Engineering vs 2.5D Floor Plan Heatmap) */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={canvasView === "PID" ? "default" : "outline"}
            onClick={() => setCanvasView("PID")}
          >
            <Layers className="h-4 w-4" />
            Sơ đồ P&amp;ID Kỹ thuật
          </Button>
          <Button
            size="sm"
            variant={canvasView === "FLOOR" ? "default" : "outline"}
            onClick={() => setCanvasView("FLOOR")}
          >
            <Map className="h-4 w-4" />
            Mặt bằng Phân xưởng (Floor Heatmap)
          </Button>
        </div>
        <span className="text-xs text-muted-foreground">
          Rê chuột lên thiết bị để xem thông số • Bấm trực tiếp để điều khiển nhanh
        </span>
      </div>

      {/* Digital Twin P&ID or 2.5D Factory Floor Heatmap */}
      {canvasView === "PID" ? (
        <DigitalTwinPid
          snapshot={displayedSnapshot}
          onSelectDevice={(dev) => setSelectedDeviceCode(dev.deviceCode)}
        />
      ) : (
        <FactoryFloorMap
          snapshot={displayedSnapshot}
          onSelectDevice={(dev) => setSelectedDeviceCode(dev.deviceCode)}
        />
      )}

      {/* V4.0 Crisp 3-Tab Engineering Deck */}
      <div className="flex items-center gap-2 flex-wrap border-b pb-3">
        <Button
          size="sm"
          variant={activeDeckTab === "CONTROL" ? "default" : "outline"}
          onClick={() => setActiveDeckTab("CONTROL")}
        >
          <Sliders className="h-4 w-4" />
          Điều khiển OT &amp; LOTO
        </Button>
        <Button
          size="sm"
          variant={activeDeckTab === "PID" ? "default" : "outline"}
          onClick={() => setActiveDeckTab("PID")}
        >
          <Gauge className="h-4 w-4" />
          Vòng kín PID Auto
          {snapshot.pid?.enabled && (
            <Badge variant="success" className="ml-1 text-[9px] px-1.5">AUTO</Badge>
          )}
        </Button>
        <Button
          size="sm"
          variant={activeDeckTab === "WHATIF" ? "default" : "outline"}
          onClick={() => setActiveDeckTab("WHATIF")}
        >
          <Sparkles className="h-4 w-4" />
          Mô phỏng What-If Sandbox
        </Button>
      </div>

      {activeDeckTab === "CONTROL" && (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <Card className="xl:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sliders className="h-5 w-5 text-primary" />
              Bảng Điều khiển Thiết bị Phân khu A (OT Bi-directional)
            </CardTitle>
            <CardDescription>
              Mọi thao tác gửi trực tiếp xuống bộ điều khiển phân khu A và ghi vết vào Nhật ký Sự kiện SOE
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* MTR-01 Control + SP/PV + LOTO */}
              <div className={`rounded-xl border p-3.5 space-y-2.5 ${motor?.lotoLocked ? "border-amber-500 bg-amber-500/10" : "bg-muted/30"}`}>
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-xs">MTR-01 Động cơ</span>
                  <div className="flex items-center gap-1">
                    {motor?.lotoLocked && (
                      <Badge variant="warning" className="text-[9px]">LOTO</Badge>
                    )}
                    <Badge variant={motor?.controlState.powerOn ? "success" : "destructive"} className="text-[10px]">
                      {motor?.status}
                    </Badge>
                  </div>
                </div>
                <div className="text-[11px] font-mono rounded-lg bg-background/70 px-2.5 py-1.5 space-y-0.5">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">SP (Đặt):</span>
                    <span className="font-bold">{motor?.controlState.powerOn ? `${motor.controlState.frequencyHz ?? 0} Hz` : "0 Hz"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">PV (Thực):</span>
                    <span className="font-bold text-cyan-500">{motor?.metrics.rpm ?? 0} RPM • {motor?.metrics.temperatureC ?? 0}°C</span>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant={motor?.controlState.powerOn ? "destructive" : "default"}
                    disabled={!canControl || busyAction || Boolean(motor?.lotoLocked)}
                    onClick={() =>
                      void sendDeviceCommand({
                        deviceCode: "MTR-01",
                        powerOn: !motor?.controlState.powerOn,
                      })
                    }
                    className="flex-1"
                  >
                    <Power className="h-3.5 w-3.5" />
                    {motor?.lotoLocked ? "LOTO" : motor?.controlState.powerOn ? "Tắt" : "Bật"}
                  </Button>
                  {motor && (
                    <Button
                      size="sm"
                      variant={motor.lotoLocked ? "outline" : "secondary"}
                      disabled={!canControl || busyAction}
                      title={motor.lotoLocked ? "Gỡ khóa LOTO" : "Khóa an toàn bảo trì LOTO"}
                      onClick={() => {
                        if (motor.lotoLocked) {
                          void handleLotoToggle(motor, false);
                        } else {
                          setLotoReasonInput("Bảo trì cơ điện / Vòng bi trục chính");
                          setLotoModalDevice(motor);
                        }
                      }}
                    >
                      {motor.lotoLocked ? <Unlock className="h-3.5 w-3.5 text-emerald-500" /> : <Lock className="h-3.5 w-3.5 text-amber-500" />}
                    </Button>
                  )}
                </div>
              </div>

              {/* PMP-01 Control + SP/PV + LOTO */}
              <div className={`rounded-xl border p-3.5 space-y-2.5 ${pump?.lotoLocked ? "border-amber-500 bg-amber-500/10" : "bg-muted/30"}`}>
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-xs">PMP-01 Bơm &amp; Bồn</span>
                  <div className="flex items-center gap-1">
                    {pump?.lotoLocked && (
                      <Badge variant="warning" className="text-[9px]">LOTO</Badge>
                    )}
                    <Badge variant={pump?.controlState.powerOn ? "success" : "secondary"} className="text-[10px]">
                      {pump?.status}
                    </Badge>
                  </div>
                </div>
                <div className="text-[11px] font-mono rounded-lg bg-background/70 px-2.5 py-1.5 space-y-0.5">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">SP (Đặt):</span>
                    <span className="font-bold">{pump?.controlState.powerOn ? "4.8 Bar / RUN" : "STOP"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">PV (Thực):</span>
                    <span className="font-bold text-cyan-500">{pump?.metrics.pressureBar ?? 0} Bar • {pump?.metrics.tankLevelPct ?? 0}%</span>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant={pump?.controlState.powerOn ? "destructive" : "default"}
                    disabled={!canControl || busyAction || Boolean(pump?.lotoLocked)}
                    onClick={() =>
                      void sendDeviceCommand({
                        deviceCode: "PMP-01",
                        powerOn: !pump?.controlState.powerOn,
                      })
                    }
                    className="flex-1"
                  >
                    <Power className="h-3.5 w-3.5" />
                    {pump?.lotoLocked ? "LOTO" : pump?.controlState.powerOn ? "Tắt Bơm" : "Bật Bơm"}
                  </Button>
                  {pump && (
                    <Button
                      size="sm"
                      variant={pump.lotoLocked ? "outline" : "secondary"}
                      disabled={!canControl || busyAction}
                      title={pump.lotoLocked ? "Gỡ khóa LOTO" : "Khóa an toàn bảo trì LOTO"}
                      onClick={() => {
                        if (pump.lotoLocked) {
                          void handleLotoToggle(pump, false);
                        } else {
                          setLotoReasonInput("Kiểm tra phớt cơ khí Bơm & Bồn áp suất");
                          setLotoModalDevice(pump);
                        }
                      }}
                    >
                      {pump.lotoLocked ? <Unlock className="h-3.5 w-3.5 text-emerald-500" /> : <Lock className="h-3.5 w-3.5 text-amber-500" />}
                    </Button>
                  )}
                </div>
              </div>

              {/* FAN-01 Control + SP/PV + LOTO */}
              <div className={`rounded-xl border p-3.5 space-y-2.5 ${fan?.lotoLocked ? "border-amber-500 bg-amber-500/10" : "bg-muted/30"}`}>
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-xs">FAN-01 Quạt Hút</span>
                  <div className="flex items-center gap-1">
                    {fan?.lotoLocked && (
                      <Badge variant="warning" className="text-[9px]">LOTO</Badge>
                    )}
                    <Badge variant={fan?.controlState.powerOn ? "success" : "secondary"} className="text-[10px]">
                      {fan?.status}
                    </Badge>
                  </div>
                </div>
                <div className="text-[11px] font-mono rounded-lg bg-background/70 px-2.5 py-1.5 space-y-0.5">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">SP (Đặt):</span>
                    <span className="font-bold">{fan?.controlState.powerOn ? `${fan.controlState.fanSpeed ?? 85}%` : "0%"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">PV (Thực):</span>
                    <span className="font-bold text-cyan-500">{fan?.metrics.rpm ?? 0} RPM</span>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant={fan?.controlState.powerOn ? "destructive" : "default"}
                    disabled={!canControl || busyAction || Boolean(fan?.lotoLocked)}
                    onClick={() =>
                      void sendDeviceCommand({
                        deviceCode: "FAN-01",
                        powerOn: !fan?.controlState.powerOn,
                        fanSpeed: fan?.controlState.powerOn ? 0 : 85,
                      })
                    }
                    className="flex-1"
                  >
                    <Wind className="h-3.5 w-3.5" />
                    {fan?.lotoLocked ? "LOTO" : fan?.controlState.powerOn ? "Tắt Quạt" : "Bật Quạt"}
                  </Button>
                  {fan && (
                    <Button
                      size="sm"
                      variant={fan.lotoLocked ? "outline" : "secondary"}
                      disabled={!canControl || busyAction}
                      title={fan.lotoLocked ? "Gỡ khóa LOTO" : "Khóa an toàn bảo trì LOTO"}
                      onClick={() => {
                        if (fan.lotoLocked) {
                          void handleLotoToggle(fan, false);
                        } else {
                          setLotoReasonInput("Vệ sinh cánh quạt & kiểm tra cảm biến hút");
                          setLotoModalDevice(fan);
                        }
                      }}
                    >
                      {fan.lotoLocked ? <Unlock className="h-3.5 w-3.5 text-emerald-500" /> : <Lock className="h-3.5 w-3.5 text-amber-500" />}
                    </Button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>Tần số Biến tần (MTR-01)</span>
                  <span className="font-mono text-primary">
                    SP: {freqSlider} Hz | PV: {motor?.metrics.rpm ?? 0} RPM
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={60}
                  value={freqSlider}
                  disabled={!canControl || Boolean(motor?.lotoLocked)}
                  onMouseDown={() => {
                    isDraggingFreqRef.current = true;
                  }}
                  onTouchStart={() => {
                    isDraggingFreqRef.current = true;
                  }}
                  onChange={(e) => setFreqSlider(Number(e.target.value))}
                  onMouseUp={() => {
                    isDraggingFreqRef.current = false;
                    void sendDeviceCommand({ deviceCode: "MTR-01", frequencyHz: freqSlider });
                  }}
                  onTouchEnd={() => {
                    isDraggingFreqRef.current = false;
                    void sendDeviceCommand({ deviceCode: "MTR-01", frequencyHz: freqSlider });
                  }}
                  className="w-full accent-cyan-500 cursor-pointer disabled:opacity-50"
                />
                <div className="flex justify-between">
                  <span className="text-[11px] text-muted-foreground">0 Hz – 60 Hz</span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!canControl || busyAction || Boolean(motor?.lotoLocked)}
                    onClick={() =>
                      void sendDeviceCommand({ deviceCode: "MTR-01", frequencyHz: freqSlider })
                    }
                  >
                    Áp dụng Hz
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>Độ mở Van Làm mát (VLV-01)</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-cyan-500">
                      SP: {valveSlider}% | PV: {valve?.metrics.valveOpenPct ?? 0}%
                    </span>
                    {valve && (
                      <button
                        type="button"
                        disabled={!canControl || busyAction}
                        onClick={() => {
                          if (valve.lotoLocked) {
                            void handleLotoToggle(valve, false);
                          } else {
                            setLotoReasonInput("Cô lập bảo trì Van điện từ VLV-01");
                            setLotoModalDevice(valve);
                          }
                        }}
                        className="px-1.5 py-0.5 rounded border text-[10px] font-mono hover:bg-accent cursor-pointer"
                        title="Khóa / Gỡ LOTO Van VLV-01"
                      >
                        {valve.lotoLocked ? "🔓 Gỡ LOTO" : "🔒 LOTO"}
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={valveSlider}
                  disabled={!canControl || Boolean(valve?.lotoLocked)}
                  onMouseDown={() => {
                    isDraggingValveRef.current = true;
                  }}
                  onTouchStart={() => {
                    isDraggingValveRef.current = true;
                  }}
                  onChange={(e) => setValveSlider(Number(e.target.value))}
                  onMouseUp={() => {
                    isDraggingValveRef.current = false;
                    void sendDeviceCommand({ deviceCode: "VLV-01", valvePercent: valveSlider });
                  }}
                  onTouchEnd={() => {
                    isDraggingValveRef.current = false;
                    void sendDeviceCommand({ deviceCode: "VLV-01", valvePercent: valveSlider });
                  }}
                  className="w-full accent-cyan-500 cursor-pointer disabled:opacity-50"
                />
                <div className="flex justify-between">
                  <span className="text-[11px] text-muted-foreground">0% (Đóng) – 100% (Mở hết)</span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!canControl || busyAction || Boolean(valve?.lotoLocked)}
                    onClick={() =>
                      void sendDeviceCommand({ deviceCode: "VLV-01", valvePercent: valveSlider })
                    }
                  >
                    Áp dụng Van %
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-5 border-amber-500/35">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-amber-500">
              <Flame className="h-5 w-5" />
              Bảng Kiểm thử Liên động &amp; Diễn tập An toàn (FAT/SAT Interlock Test Bench)
            </CardTitle>
            <CardDescription>
              Kích hoạt kịch bản kiểm định khóa liên động (&lt;500ms) và quy trình phát sinh phiếu bảo trì CMMS tự động
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <Button
              variant="outline"
              disabled={!canControl || busyAction}
              onClick={() => void injectFault("MOTOR_JAM_OVERHEAT")}
              className="w-full justify-between border-rose-500/40 hover:bg-rose-500/10"
            >
              <span>🔥 Kẹt động cơ gây quá nhiệt (&gt; 95°C)</span>
              <Badge variant="destructive" className="text-[10px]">Auto-Trip + CMMS</Badge>
            </Button>

            <Button
              variant="outline"
              disabled={!canControl || busyAction}
              onClick={() => void injectFault("TOXIC_GAS_LEAK")}
              className="w-full justify-between border-amber-500/40 hover:bg-amber-500/10"
            >
              <span>☠️ Rò rỉ khí độc CO &gt; 50 ppm trong xưởng</span>
              <Badge variant="warning" className="text-[10px]">Auto-Fan 100%</Badge>
            </Button>

            <Button
              variant="outline"
              disabled={!canControl || busyAction}
              onClick={() => void injectFault("BEARING_DEGRADATION")}
              className="w-full justify-between"
            >
              <span>📳 Mòn vòng bi tăng độ rung (&gt; 7 mm/s)</span>
              <Badge variant="default" className="text-[10px]">Predictive Alert</Badge>
            </Button>

            <Button
              variant="secondary"
              disabled={!canControl || busyAction}
              onClick={() => void injectFault("CLEAR_FAULTS")}
              className="w-full mt-2"
            >
              <RotateCcw className="h-4 w-4" />
              Xóa sự cố &amp; Khôi phục Trạng thái Chuẩn
            </Button>
          </CardContent>
        </Card>
      </div>
      )}

      {activeDeckTab === "PID" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <Card className="xl:col-span-6 border-cyan-500/35">
            <CardHeader>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <CardTitle className="flex items-center gap-2">
                  <Gauge className="h-5 w-5 text-cyan-500" />
                  Bộ điều khiển Vòng kín PID Điều nhiệt (MTR-01 / VLV-01)
                </CardTitle>
                <Badge variant={snapshot.pid?.enabled ? "success" : "secondary"}>
                  {snapshot.pid?.enabled ? "PID AUTO ACTIVE" : "MANUAL MODE"}
                </Badge>
              </div>
              <CardDescription>
                Tự động điều tiết độ mở Van làm mát VLV-01 &amp; tần số biến tần để hội tụ PV bám sát Setpoint SP.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border p-3 bg-muted/20">
                  <label className="text-[11px] font-bold uppercase text-muted-foreground">SP Nhiệt độ (°C)</label>
                  <Input
                    type="number"
                    min={40}
                    max={85}
                    step="0.5"
                    disabled={!canControl}
                    value={pidSetpoint}
                    onChange={(e) => setPidSetpoint(Number(e.target.value))}
                    className="mt-1 font-mono font-bold"
                  />
                </div>
                <div className="rounded-xl border p-3 bg-muted/20">
                  <label className="text-[11px] font-bold uppercase text-muted-foreground">Hệ số Kp</label>
                  <Input
                    type="number"
                    min={0}
                    max={10}
                    step="0.1"
                    disabled={!canControl}
                    value={pidKp}
                    onChange={(e) => setPidKp(Number(e.target.value))}
                    className="mt-1 font-mono font-bold"
                  />
                </div>
                <div className="rounded-xl border p-3 bg-muted/20">
                  <label className="text-[11px] font-bold uppercase text-muted-foreground">Hệ số Ki</label>
                  <Input
                    type="number"
                    min={0}
                    max={3}
                    step="0.05"
                    disabled={!canControl}
                    value={pidKi}
                    onChange={(e) => setPidKi(Number(e.target.value))}
                    className="mt-1 font-mono font-bold"
                  />
                </div>
                <div className="rounded-xl border p-3 bg-muted/20">
                  <label className="text-[11px] font-bold uppercase text-muted-foreground">Hệ số Kd</label>
                  <Input
                    type="number"
                    min={0}
                    max={5}
                    step="0.1"
                    disabled={!canControl}
                    value={pidKd}
                    onChange={(e) => setPidKd(Number(e.target.value))}
                    className="mt-1 font-mono font-bold"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <Button
                  disabled={!canControl || pidSaving}
                  onClick={() => void applyPidConfig(true)}
                  className="flex-1 font-bold"
                >
                  Bật &amp; Nạp thông số PID Auto
                </Button>
                <Button
                  variant="outline"
                  disabled={!canControl || pidSaving}
                  onClick={() => void applyPidConfig(false)}
                >
                  Chuyển về Manual
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="xl:col-span-6">
            <CardHeader>
              <CardTitle>Giám sát Hội tụ Vòng kín Thời gian thực (1s Loop)</CardTitle>
              <CardDescription>
                Công thức rời rạc: CV(t) = 35 + Kp·(PV - SP) + Ki·∫e + Kd·ΔPV
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl border p-3 bg-muted/30">
                  <span className="text-muted-foreground">Giá trị thực (PV)</span>
                  <p className="text-xl font-extrabold font-mono text-cyan-400 mt-1">
                    {snapshot.pid?.processValueC ?? motorTemp}°C
                  </p>
                </div>
                <div className="rounded-xl border p-3 bg-muted/30">
                  <span className="text-muted-foreground">Sai số (SP - PV)</span>
                  <p className="text-xl font-extrabold font-mono text-amber-400 mt-1">
                    {snapshot.pid?.errorSpMinusPv ?? 0}°C
                  </p>
                </div>
                <div className="rounded-xl border p-3 bg-muted/30">
                  <span className="text-muted-foreground">Tín hiệu ra (CV %)</span>
                  <p className="text-xl font-extrabold font-mono text-emerald-500 mt-1">
                    {snapshot.pid?.outputCvPct ?? 35}%
                  </p>
                </div>
                <div className="rounded-xl border p-3 bg-muted/30">
                  <span className="text-muted-foreground">Trạng thái hội tụ</span>
                  <p className="mt-1.5">
                    <Badge variant={snapshot.pid?.converged ? "success" : "warning"}>
                      {snapshot.pid?.converged ? "ỔN ĐỊNH (±1.2°C)" : "ĐANG BÁM MỤC TIÊU"}
                    </Badge>
                  </p>
                </div>
              </div>
              <div className="rounded-xl border p-3 text-xs font-mono text-muted-foreground flex flex-wrap justify-between gap-2 bg-muted/15">
                <span>Integral Σe: {snapshot.pid?.integralTerm ?? 0}</span>
                <span>Derivative ΔPV: {snapshot.pid?.derivativeTerm ?? 0}</span>
                <span>Auto VFD Trim: {snapshot.pid?.autoFreqHz ?? 42} Hz</span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {activeDeckTab === "WHATIF" && <WhatIfSandbox />}

      {/* 8 Devices Live Matrix with Vietnamese Metric Labels */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" />
            Trạng thái 8 Thiết bị &amp; Cảm biến Công nghiệp Thời gian thực
            {dvrMode === "REPLAY" && (
              <Badge variant="warning" className="ml-2 text-[10px]">
                DVR REPLAY @ {new Date(displayedSnapshot.timestamp).toLocaleTimeString("vi-VN")}
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {displayedSnapshot.devices.map((dev) => {
              const isDanger = dev.status === "FAULT" || dev.status === "INTERLOCK_TRIPPED";
              const isWarn = dev.status === "WARNING";
              return (
                <div
                  key={dev.deviceCode}
                  className={`rounded-xl border p-3.5 space-y-2 transition ${
                    isDanger
                      ? "border-rose-500/60 bg-rose-500/10"
                      : isWarn
                      ? "border-amber-500/50 bg-amber-500/5"
                      : "bg-muted/20"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-extrabold text-primary">
                      {dev.deviceCode}
                    </span>
                    <div className="flex items-center gap-1">
                      {dev.lotoLocked && (
                        <Badge variant="warning" className="text-[9px] px-1.5">
                          <Lock className="h-2.5 w-2.5" /> LOTO
                        </Badge>
                      )}
                      {dev.isHardwareLive && (
                        <Badge variant="success" className="text-[9px] px-1.5">
                          <Cpu className="h-2.5 w-2.5" /> ESP32
                        </Badge>
                      )}
                      <Badge
                        variant={isDanger ? "destructive" : isWarn ? "warning" : dev.status === "RUNNING" ? "success" : "secondary"}
                        className="text-[9px]"
                      >
                        {dev.status}
                      </Badge>
                    </div>
                  </div>
                  <p className="text-xs font-bold truncate">{dev.name}</p>
                  <div className="text-xs text-muted-foreground space-y-1 tabular-nums">
                    {Object.entries(dev.metrics).map(([k, v]) => {
                      const meta = METRIC_DISPLAY[k] ?? { label: k, unit: "" };
                      return (
                        <div key={k} className="flex justify-between gap-2">
                          <span>{meta.label}:</span>
                          <strong className="text-foreground font-mono">
                            {v} {meta.unit}
                          </strong>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* LOTO Safety Tagging Confirmation Modal */}
      {lotoModalDevice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border-2 border-amber-500 bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-amber-500">
              <ShieldOff className="h-8 w-8 shrink-0" />
              <div>
                <h3 className="text-lg font-extrabold">
                  KHÓA AN TOÀN BẢO TRÌ LOTO ({lotoModalDevice.deviceCode})
                </h3>
                <p className="text-xs text-muted-foreground">
                  Thiết bị sẽ bị ngắt tải ngay lập tức và chặn mọi lệnh bật máy từ xa / MES cho đến khi Kỹ sư gỡ thẻ LOTO.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase text-muted-foreground">
                Lý do cô lập thiết bị (Ghi vào Nhật ký SOE):
              </label>
              <Input
                value={lotoReasonInput}
                onChange={(e) => setLotoReasonInput(e.target.value)}
                placeholder="VD: Bảo trì vòng bi / Thay phớt bơm"
                autoFocus
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setLotoModalDevice(null)}>
                Hủy
              </Button>
              <Button
                variant="default"
                className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold"
                disabled={busyAction || !lotoReasonInput.trim()}
                onClick={() =>
                  void handleLotoToggle(lotoModalDevice, true, lotoReasonInput.trim())
                }
              >
                <Lock className="h-4 w-4" />
                Áp dụng Khóa LOTO
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 2-Step E-STOP Safety Confirmation Modal */}
      {eStopModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border-2 border-rose-500 bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-500">
              <OctagonAlert className="h-8 w-8 shrink-0" />
              <div>
                <h3 className="text-lg font-extrabold">XÁC NHẬN DỪNG KHẨN CẤP 2 BƯỚC</h3>
                <p className="text-xs text-muted-foreground">
                  Lệnh E-STOP sẽ ngắt điện toàn bộ Phân khu A và mở Van xả áp 100%.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase text-muted-foreground">
                Nhập chính xác chữ <code className="text-rose-500 font-mono">ESTOP</code> để xác nhận:
              </label>
              <Input
                value={eStopConfirmInput}
                onChange={(e) => setEStopConfirmInput(e.target.value)}
                placeholder="ESTOP"
                className="font-mono uppercase font-bold"
                autoFocus
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setEStopModalOpen(false)}>
                Hủy
              </Button>
              <Button
                variant="destructive"
                disabled={busyAction || eStopConfirmInput.trim().toUpperCase() !== "ESTOP"}
                onClick={() => void handleEStop("TRIGGER")}
              >
                <CheckCircle2 className="h-4 w-4" />
                KÍCH HOẠT E-STOP NGAY
              </Button>
            </div>
          </div>
        </div>
      )}
      <DeviceControlDrawer
        device={
          selectedDeviceCode
            ? snapshot.devices.find((d) => d.deviceCode === selectedDeviceCode) ?? null
            : null
        }
        pidState={snapshot.pid}
        canControl={canControl}
        busyAction={busyAction}
        onClose={() => setSelectedDeviceCode(null)}
        onCommand={sendDeviceCommand}
        onRequestLoto={(dev) => {
          setLotoReasonInput("Bảo trì cơ điện / Cô lập an toàn");
          setLotoModalDevice(dev);
        }}
        onReleaseLoto={(dev) => handleLotoToggle(dev, false)}
      />

      <ConfirmActionModal
        open={Boolean(pendingConfirm)}
        spec={pendingConfirm?.spec ?? null}
        busy={busyAction}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={async () => {
          if (!pendingConfirm) return;
          const runFn = pendingConfirm.run;
          setPendingConfirm(null);
          await runFn();
        }}
      />
    </div>
  );
}
