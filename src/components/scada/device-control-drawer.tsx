"use client";

import * as React from "react";
import Link from "next/link";
import {
  X,
  Power,
  Lock,
  Unlock,
  Wind,
  Activity,
  Wrench,
  Sliders,
  ShieldCheck,
} from "lucide-react";
import type { DeviceSnapshotItem, PidState } from "@/server/engine/plant-engine";
import { METRIC_DISPLAY } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function DeviceControlDrawer({
  device,
  pidState,
  canControl,
  busyAction,
  onClose,
  onCommand,
  onRequestLoto,
  onReleaseLoto,
}: {
  device: DeviceSnapshotItem | null;
  pidState?: PidState;
  canControl: boolean;
  busyAction: boolean;
  onClose: () => void;
  onCommand: (payload: {
    deviceCode: "MTR-01" | "PMP-01" | "VLV-01" | "FAN-01";
    powerOn?: boolean;
    frequencyHz?: number;
    valvePercent?: number;
    fanSpeed?: number;
  }) => Promise<void>;
  onRequestLoto: (device: DeviceSnapshotItem) => void;
  onReleaseLoto: (device: DeviceSnapshotItem) => Promise<void>;
}) {
  const [freqInput, setFreqInput] = React.useState(device?.controlState.frequencyHz ?? 42);
  const [valveInput, setValveInput] = React.useState(device?.controlState.valvePercent ?? 35);
  const [fanInput, setFanInput] = React.useState(device?.controlState.fanSpeed ?? 85);

  React.useEffect(() => {
    if (!device) return;
    if (device.controlState.frequencyHz !== undefined) {
      setFreqInput(device.controlState.frequencyHz);
    }
    if (device.controlState.valvePercent !== undefined) {
      setValveInput(device.controlState.valvePercent);
    }
    if (device.controlState.fanSpeed !== undefined) {
      setFanInput(device.controlState.fanSpeed || 85);
    }
  }, [device?.deviceCode, device?.controlState.frequencyHz, device?.controlState.valvePercent, device?.controlState.fanSpeed]);

  React.useEffect(() => {
    if (!device) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [device, onClose]);

  if (!device) return null;

  const isZoneA = device.zone === "ZONE_A";
  const isDanger = device.status === "FAULT" || device.status === "INTERLOCK_TRIPPED";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Điều khiển thiết bị ${device.deviceCode}`}
      className="fixed inset-0 z-[75] flex justify-end bg-black/60 backdrop-blur-xs no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-card text-card-foreground border-l h-full flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="default" className="font-mono">{device.deviceCode}</Badge>
              <Badge variant={isDanger ? "destructive" : device.status === "RUNNING" ? "success" : "secondary"}>
                {device.status}
              </Badge>
              {device.lotoLocked && (
                <Badge variant="warning">🔒 LOTO LOCKED</Badge>
              )}
              {device.isHardwareLive && (
                <Badge variant="success">ESP32 LIVE</Badge>
              )}
            </div>
            <h3 className="font-extrabold text-base mt-2">{device.name}</h3>
            <p className="text-xs text-muted-foreground font-mono mt-0.5">
              Giao thức: {device.protocol} • Khu vực: {device.zone}
            </p>
          </div>
          <Button size="icon" variant="ghost" aria-label="Đóng bảng điều khiển thiết bị" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {device.lotoLocked && (
            <div className="rounded-xl border border-amber-500/50 bg-amber-500/10 p-3.5 text-xs space-y-1">
              <p className="font-extrabold text-amber-500">
                Thiết bị đang được Khóa An toàn Bảo trì LOTO
              </p>
              <p className="text-foreground/80">Lý do: {device.lotoReason || "Đang bảo trì cơ điện"}</p>
              <p className="text-muted-foreground font-mono">
                Khóa bởi: {device.lotoLockedBy || "Kỹ sư"}
              </p>
            </div>
          )}

          {/* Live Metrics Matrix */}
          <div className="rounded-2xl border bg-muted/30 p-4 space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5" />
              Thông số Đo lường Thời gian thực (PV)
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {Object.entries(device.metrics).map(([k, v]) => {
                const meta = METRIC_DISPLAY[k] ?? { label: k, unit: "" };
                return (
                  <div key={k} className="rounded-xl border bg-background p-2.5">
                    <span className="text-[11px] text-muted-foreground">{meta.label}</span>
                    <p className="text-lg font-extrabold font-mono tabular-nums mt-0.5">
                      {v} <span className="text-xs font-normal text-muted-foreground">{meta.unit}</span>
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Zone A Quick Bi-Directional Controls */}
          {isZoneA && (
            <div className="rounded-2xl border bg-muted/30 p-4 space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-500 flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5" />
                Điều khiển Tức thì (SP / Actuator)
              </p>

              {device.deviceCode === "MTR-01" && (
                <>
                  <Button
                    className="w-full font-bold"
                    variant={device.controlState.powerOn ? "destructive" : "default"}
                    disabled={!canControl || busyAction || device.lotoLocked}
                    onClick={() =>
                      void onCommand({
                        deviceCode: "MTR-01",
                        powerOn: !device.controlState.powerOn,
                      })
                    }
                  >
                    <Power className="h-4 w-4" />
                    {device.lotoLocked
                      ? "Đang khóa LOTO"
                      : device.controlState.powerOn
                      ? "Dừng Động cơ MTR-01"
                      : "Khởi động Động cơ MTR-01"}
                  </Button>

                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-slate-400">SP Biến tần (0–60 Hz):</span>
                      <strong className="text-cyan-400 tabular-nums">{freqInput} Hz ({freqInput * 30} RPM)</strong>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      value={freqInput}
                      disabled={!canControl || busyAction || device.lotoLocked}
                      onChange={(e) => setFreqInput(Number(e.target.value))}
                      className="w-full accent-cyan-400 cursor-pointer"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full"
                      disabled={!canControl || busyAction || device.lotoLocked}
                      onClick={() =>
                        void onCommand({ deviceCode: "MTR-01", frequencyHz: freqInput })
                      }
                    >
                      Áp dụng Tần số {freqInput} Hz
                    </Button>
                  </div>
                </>
              )}

              {device.deviceCode === "PMP-01" && (
                <Button
                  className="w-full font-bold"
                  variant={device.controlState.powerOn ? "destructive" : "default"}
                  disabled={!canControl || busyAction || device.lotoLocked}
                  onClick={() =>
                    void onCommand({
                      deviceCode: "PMP-01",
                      powerOn: !device.controlState.powerOn,
                    })
                  }
                >
                  <Power className="h-4 w-4" />
                  {device.lotoLocked
                    ? "Đang khóa LOTO"
                    : device.controlState.powerOn
                    ? "Tắt Bơm Thanh trùng PMP-01"
                    : "Bật Bơm Thanh trùng PMP-01"}
                </Button>
              )}

              {device.deviceCode === "VLV-01" && (
                <div className="space-y-2">
                  {pidState?.enabled && (
                    <Badge variant="success" className="text-[10px]">
                      PID Auto đang điều tiết CV = {pidState.outputCvPct}%
                    </Badge>
                  )}
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-slate-400">SP Độ mở Van (0–100%):</span>
                    <strong className="text-cyan-400 tabular-nums">{valveInput}%</strong>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={valveInput}
                    disabled={!canControl || busyAction || device.lotoLocked}
                    onChange={(e) => setValveInput(Number(e.target.value))}
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full"
                    disabled={!canControl || busyAction || device.lotoLocked}
                    onClick={() =>
                      void onCommand({ deviceCode: "VLV-01", valvePercent: valveInput })
                    }
                  >
                    Áp dụng Độ mở Van {valveInput}%
                  </Button>
                </div>
              )}

              {device.deviceCode === "FAN-01" && (
                <div className="space-y-3">
                  <Button
                    className="w-full font-bold"
                    variant={device.controlState.powerOn ? "destructive" : "default"}
                    disabled={!canControl || busyAction || device.lotoLocked}
                    onClick={() =>
                      void onCommand({
                        deviceCode: "FAN-01",
                        powerOn: !device.controlState.powerOn,
                        fanSpeed: device.controlState.powerOn ? 0 : fanInput,
                      })
                    }
                  >
                    <Wind className="h-4 w-4" />
                    {device.lotoLocked
                      ? "Đang khóa LOTO"
                      : device.controlState.powerOn
                      ? "Tắt Quạt hút FAN-01"
                      : "Bật Quạt hút FAN-01"}
                  </Button>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-slate-400">Tốc độ Quạt (%):</span>
                      <strong className="text-emerald-400 tabular-nums">{fanInput}%</strong>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={100}
                      value={fanInput}
                      disabled={!canControl || busyAction || device.lotoLocked}
                      onChange={(e) => setFanInput(Number(e.target.value))}
                      className="w-full accent-emerald-400 cursor-pointer"
                    />
                  </div>
                </div>
              )}

              {/* LOTO Quick Action */}
              <div className="pt-3 border-t border-slate-800">
                {device.lotoLocked ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full border-emerald-500/50 text-emerald-400"
                    disabled={!canControl || busyAction}
                    onClick={() => void onReleaseLoto(device)}
                  >
                    <Unlock className="h-4 w-4" />
                    Gỡ Khóa Bảo trì LOTO
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="w-full text-amber-400 border border-amber-500/30"
                    disabled={!canControl || busyAction}
                    onClick={() => onRequestLoto(device)}
                  >
                    <Lock className="h-4 w-4" />
                    Áp dụng Khóa An toàn LOTO
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Zone B HSE Compliance Summary */}
          {!isZoneA && (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-xs space-y-2">
              <p className="font-bold text-emerald-400 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4" />
                Cảm biến Quan trắc Tự động (SHA-256 Sealed)
              </p>
              <p className="text-slate-300 leading-relaxed">
                Dữ liệu từ {device.deviceCode} được niêm phong chuỗi băm SHA-256 mỗi 15 giây phục vụ đối soát QCVN 40:2011/BTNMT (Cột A) và QCVN 05:2023/BTNMT / OSHA.
              </p>
            </div>
          )}

          {/* Quick Links */}
          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <Link href="/analytics">
              <Button size="sm" variant="outline" className="w-full">
                <Activity className="h-3.5 w-3.5" />
                Xem Telemetry
              </Button>
            </Link>
            <Link href="/cmms">
              <Button size="sm" variant="outline" className="w-full">
                <Wrench className="h-3.5 w-3.5" />
                Phiếu Bảo trì CMMS
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
