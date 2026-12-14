"use client";

import * as React from "react";
import type { DeviceSnapshotItem, PlantSnapshot } from "@/server/engine/plant-engine";
import { METRIC_DISPLAY } from "@/lib/utils";

interface HoverState {
  device: DeviceSnapshotItem;
  x: number;
  y: number;
}

export const DigitalTwinPid = React.memo(function DigitalTwinPid({
  snapshot,
  onSelectDevice,
}: {
  snapshot: PlantSnapshot;
  onSelectDevice?: (device: DeviceSnapshotItem) => void;
}) {
  const [hovered, setHovered] = React.useState<HoverState | null>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const motor = snapshot.devices.find((d) => d.deviceCode === "MTR-01");
  const pump = snapshot.devices.find((d) => d.deviceCode === "PMP-01");
  const valve = snapshot.devices.find((d) => d.deviceCode === "VLV-01");
  const fan = snapshot.devices.find((d) => d.deviceCode === "FAN-01");
  const gas = snapshot.devices.find((d) => d.deviceCode === "ENV-GAS");
  const pm25 = snapshot.devices.find((d) => d.deviceCode === "ENV-PM25");
  const ww = snapshot.devices.find((d) => d.deviceCode === "ENV-WW");
  const cold = snapshot.devices.find((d) => d.deviceCode === "ENV-COLD");

  const rpm = motor?.metrics.rpm ?? 0;
  const motorTemp = motor?.metrics.temperatureC ?? 0;
  const motorVib = motor?.metrics.vibrationMmS ?? 0;
  const motorRunning = rpm > 30;
  const motorSpinSec = motorRunning ? Math.max(0.22, (1400 / Math.max(200, rpm)) * 0.7) : 0;

  const tankLevel = Math.max(10, Math.min(95, pump?.metrics.tankLevelPct ?? 60));
  const pressure = pump?.metrics.pressureBar ?? 0;
  const flowRate = pump?.metrics.flowRateLpm ?? 0;
  const pumpRunning = Boolean(pump?.controlState.powerOn) && !snapshot.eStopActive && !pump?.lotoLocked;

  const pipeFlowSec = flowRate > 1 ? Math.max(0.35, Math.min(1.8, 130 / flowRate)) : 1.5;

  const valvePct = valve?.metrics.valveOpenPct ?? valve?.controlState.valvePercent ?? 0;
  const fanRpm = fan?.metrics.rpm ?? 0;
  const fanRunning = fanRpm > 50;

  const hasCritical =
    snapshot.eStopActive ||
    snapshot.activeAlarms.some(
      (a) => (a.severity === "CRITICAL" || a.priorityLevel === "HIGH_HIGH") && a.status === "UNACK"
    );

  const lotoCount = [motor, pump, valve, fan].filter((d) => d?.lotoLocked).length;
  const gasDanger = (gas?.metrics.coPpm ?? 0) > 30 || (gas?.metrics.nh3Ppm ?? 0) > 25;
  const motorHot = motorTemp >= 85;
  const isLatchedSafe =
    motor?.status === "INTERLOCK_TRIPPED" &&
    !motorRunning &&
    !motorHot &&
    !gasDanger &&
    !snapshot.eStopActive;

  function handleHover(dev: DeviceSnapshotItem | undefined, e: React.MouseEvent) {
    if (!dev || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setHovered({
      device: dev,
      x: Math.min(rect.width - 235, Math.max(12, e.clientX - rect.left + 14)),
      y: Math.min(rect.height - 135, Math.max(48, e.clientY - rect.top - 20)),
    });
  }

  return (
    <div
      ref={containerRef}
      className={`rounded-2xl border bg-slate-950/95 text-slate-100 p-4 shadow-2xl overflow-hidden relative transition-shadow ${
        hasCritical && !isLatchedSafe
          ? "border-rose-500/60 glow-rose"
          : snapshot.pid?.enabled
          ? "border-cyan-500/45 glow-cyan"
          : "border-slate-800"
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-cyan-400 animate-pulse" />
          <span className="text-xs font-extrabold uppercase tracking-wider text-cyan-400">
            Sơ đồ P&amp;ID Digital Twin — Chuẩn ISA-101 (Bấm vào thiết bị để điều khiển)
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums flex-wrap">
          {snapshot.pid?.enabled && (
            <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/60 text-cyan-300 font-bold">
              PID AUTO • SP {snapshot.pid.setpointTempC}°C / CV {snapshot.pid.outputCvPct}%
            </span>
          )}
          {lotoCount > 0 && (
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-slate-950 font-extrabold">
              🔒 LOTO LOCKED ({lotoCount})
            </span>
          )}
          {snapshot.eStopActive && (
            <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white font-bold animate-pulse">
              E-STOP KÍCH HOẠT
            </span>
          )}
          {isLatchedSafe && (
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400 text-amber-300 font-bold">
              INTERLOCK LATCHED • AN TOÀN
            </span>
          )}
          {hasCritical && !snapshot.eStopActive && !isLatchedSafe && (
            <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-500 text-rose-400 font-bold animate-pulse">
              BÁO ĐỘNG KHẨN CẤP
            </span>
          )}
          <span suppressHydrationWarning className="text-slate-400">
            {new Date(snapshot.timestamp).toLocaleTimeString("vi-VN")}
          </span>
        </div>
      </div>

      <svg
        viewBox="0 0 980 375"
        className="w-full h-auto rounded-xl bg-slate-900/90 border border-slate-800/90"
        onMouseLeave={() => setHovered(null)}
      >
        <defs>
          <pattern id="pidGrid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#1e293b" strokeWidth="0.7" />
          </pattern>
          <linearGradient id="inoxShell" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#0f172a" />
            <stop offset="35%" stopColor="#1e293b" />
            <stop offset="65%" stopColor="#334155" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
          <linearGradient id="tankLiquid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={motorHot ? "#f59e0b" : "#22d3ee"} stopOpacity="0.9" />
            <stop offset="100%" stopColor="#0369a1" stopOpacity="0.96" />
          </linearGradient>
          <clipPath id="tankSightClip">
            <rect x="8" y="34" width="96" height="142" rx="10" />
          </clipPath>
          <filter id="neonGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect width="980" height="375" fill="url(#pidGrid)" />

        {/* Zone Containers */}
        <rect x="14" y="14" width="644" height="346" rx="14" fill="#0b1324" fillOpacity="0.45" stroke="#1e3a5f" strokeWidth="1.5" strokeDasharray="6 4" />
        <text x="28" y="34" fill="#38bdf8" fontSize="11" fontWeight="700">
          PHÂN KHU A: DÂY CHUYỀN THANH TRÙNG &amp; GIẢI NHIỆT TUẦN HOÀN
        </text>

        <rect x="670" y="14" width="296" height="346" rx="14" fill="#091a16" fillOpacity="0.4" stroke="#1e463a" strokeWidth="1.5" strokeDasharray="6 4" />
        <text x="684" y="34" fill="#34d399" fontSize="11" fontWeight="700">
          PHÂN KHU B: QUAN TRẮC MÔI TRƯỜNG &amp; KHO LẠNH
        </text>

        {/* PIPELINES */}
        {/* Tank -> Pump -> Motor Jacket */}
        <path d="M 152 248 L 248 248 L 248 148 L 348 148" fill="none" stroke="#1e293b" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />
        <path
          d="M 152 248 L 248 248 L 248 148 L 348 148"
          fill="none"
          stroke={pumpRunning ? "#06b6d4" : "#334155"}
          strokeWidth="5"
          className={pumpRunning ? "animate-pipe-flow" : ""}
          style={{ "--flow-duration": `${pipeFlowSec}s` } as React.CSSProperties}
        />

        {/* Motor -> Valve -> Cooling Tower & Wastewater */}
        <path d="M 472 148 L 570 148 L 570 250 L 688 250" fill="none" stroke="#1e293b" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />
        <path
          d="M 472 148 L 570 148 L 570 250 L 688 250"
          fill="none"
          stroke={valvePct > 0 && (pumpRunning || motorRunning) ? "#38bdf8" : "#334155"}
          strokeWidth="5"
          className={valvePct > 0 && (pumpRunning || motorRunning) ? "animate-pipe-flow" : ""}
          style={{ "--flow-duration": `${pipeFlowSec}s` } as React.CSSProperties}
        />

        {/* 1. STAINLESS PASTEURIZATION TANK (PMP-01) */}
        <g
          transform="translate(30, 82)"
          role="button"
          tabIndex={0}
          aria-label="Mở bảng điều khiển Bồn Thanh Trùng PMP-01"
          className="cursor-pointer focus:outline-none"
          onMouseMove={(e) => handleHover(pump, e)}
          onClick={() => pump && onSelectDevice?.(pump)}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && pump) {
              e.preventDefault();
              onSelectDevice?.(pump);
            }
          }}
        >
          {/* Elliptical Top & Bottom Domes */}
          <ellipse cx="58" cy="14" rx="56" ry="12" fill="url(#inoxShell)" stroke="#475569" strokeWidth="2" />
          <rect x="2" y="14" width="112" height="172" rx="10" fill="url(#inoxShell)" stroke={pumpRunning ? "#06b6d4" : "#475569"} strokeWidth="2.5" />

          {/* Sight-Window Cutaway with Animated Sloshing Liquid */}
          <rect x="10" y="38" width="96" height="138" rx="10" fill="#09101d" stroke="#334155" strokeWidth="1.5" />
          <g clipPath="url(#tankSightClip)">
            <g className={pumpRunning ? "animate-liquid-wave" : ""}>
              <path
                d={`M -12 ${176 - (tankLevel / 100) * 134} Q 24 ${170 - (tankLevel / 100) * 134} 56 ${176 - (tankLevel / 100) * 134} T 124 ${176 - (tankLevel / 100) * 134} L 124 190 L -12 190 Z`}
                fill="url(#tankLiquid)"
                style={{ transition: "all 0.6s ease" }}
              />
            </g>
          </g>

          {/* Scale ticks */}
          <line x1="14" y1="72" x2="22" y2="72" stroke="#64748b" strokeWidth="1.2" />
          <line x1="14" y1="106" x2="26" y2="106" stroke="#94a3b8" strokeWidth="1.5" />
          <line x1="14" y1="140" x2="22" y2="140" stroke="#64748b" strokeWidth="1.2" />

          {/* Tank Title - Unobstructed */}
          <text x="58" y="29" textAnchor="middle" fill="#f8fafc" fontSize="11" fontWeight="800">
            BỒN THANH TRÙNG
          </text>
          <text x="58" y="108" textAnchor="middle" fill="#ffffff" fontSize="22" fontWeight="900">
            {tankLevel.toFixed(0)}%
          </text>
          <text x="58" y="130" textAnchor="middle" fill="#bae6fd" fontSize="12" fontWeight="700">
            {pressure.toFixed(2)} Bar
          </text>

          {/* Pressure Dial shifted cleanly outside top-right shoulder so it never overlaps text */}
          <line x1="112" y1="22" x2="122" y2="22" stroke="#38bdf8" strokeWidth="2.5" />
          <g transform="translate(136, 22)">
            <circle cx="0" cy="0" r="15" fill="#0f172a" stroke="#38bdf8" strokeWidth="2" />
            <line
              x1="0"
              y1="0"
              x2={Math.cos(((Math.min(8, pressure) / 8) * 240 - 210) * (Math.PI / 180)) * 10}
              y2={Math.sin(((Math.min(8, pressure) / 8) * 240 - 210) * (Math.PI / 180)) * 10}
              stroke="#22d3ee"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <circle cx="0" cy="0" r="2.2" fill="#e2e8f0" />
          </g>

          <text x="58" y="205" textAnchor="middle" fill="#cbd5e1" fontSize="11" fontWeight="700">
            PMP-01 • {flowRate.toFixed(0)} L/phút
          </text>
          {pump?.lotoLocked && (
            <g transform="translate(8, 146)">
              <rect x="0" y="0" width="96" height="22" rx="6" fill="#f59e0b" stroke="#fef08a" strokeWidth="1.5" />
              <text x="48" y="15" textAnchor="middle" fill="#0f172a" fontSize="10" fontWeight="900">
                🔒 LOTO LOCKED
              </text>
            </g>
          )}
        </g>

        {/* 2. PUMP IMPELLER */}
        <g
          transform="translate(248, 248)"
          className="cursor-pointer"
          onMouseMove={(e) => handleHover(pump, e)}
          onClick={() => pump && onSelectDevice?.(pump)}
        >
          <circle cx="0" cy="0" r="26" fill="#0f172a" stroke={pumpRunning ? "#06b6d4" : "#475569"} strokeWidth="3" />
          <g
            className={pumpRunning ? "animate-scada-spin" : ""}
            style={{ "--spin-duration": `${Math.max(0.45, pipeFlowSec * 0.7)}s` } as React.CSSProperties}
          >
            <path d="M -3 -16 L 3 -16 L 2 0 L -2 0 Z" fill={pumpRunning ? "#22d3ee" : "#64748b"} />
            <path d="M -3 16 L 3 16 L 2 0 L -2 0 Z" fill={pumpRunning ? "#22d3ee" : "#64748b"} />
            <path d="M -16 -3 L -16 3 L 0 2 L 0 -2 Z" fill={pumpRunning ? "#22d3ee" : "#64748b"} />
            <path d="M 16 -3 L 16 3 L 0 2 L 0 -2 Z" fill={pumpRunning ? "#22d3ee" : "#64748b"} />
          </g>
          <circle cx="0" cy="0" r="5" fill="#e2e8f0" />
          <text x="0" y="40" textAnchor="middle" fill={pumpRunning ? "#22d3ee" : "#94a3b8"} fontSize="10" fontWeight="800">
            {pumpRunning ? "BƠM: RUN" : "BƠM: STOP"}
          </text>
        </g>

        {/* 3. FINNED VFD MOTOR (MTR-01) */}
        <g
          transform="translate(348, 82)"
          role="button"
          tabIndex={0}
          aria-label="Mở bảng điều khiển Động cơ Biến tần MTR-01"
          className="cursor-pointer focus:outline-none"
          onMouseMove={(e) => handleHover(motor, e)}
          onClick={() => motor && onSelectDevice?.(motor)}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && motor) {
              e.preventDefault();
              onSelectDevice?.(motor);
            }
          }}
        >
          {/* Cooling Fins */}
          {[14, 24, 34, 94, 104, 114].map((x) => (
            <line key={x} x1={x} y1="-5" x2={x} y2="132" stroke="#334155" strokeWidth="3" strokeLinecap="round" />
          ))}
          <rect
            x="0"
            y="0"
            width="128"
            height="128"
            rx="16"
            fill="#0f172a"
            filter={motorRunning ? "url(#neonGlow)" : undefined}
            stroke={
              motor?.status === "INTERLOCK_TRIPPED" || motor?.status === "FAULT"
                ? "#ef4444"
                : motorHot
                ? "#f59e0b"
                : motorRunning
                ? "#10b981"
                : "#475569"
            }
            strokeWidth="3"
          />
          <text x="64" y="20" textAnchor="middle" fill="#f8fafc" fontSize="11" fontWeight="800">
            MTR-01 • VFD
          </text>
          <g transform="translate(64, 65)">
            <circle cx="0" cy="0" r="29" fill="#1e293b" stroke={motorRunning ? "#10b981" : "#334155"} strokeWidth="2" />
            <g
              className={motorRunning ? "animate-scada-spin" : ""}
              style={{ "--spin-duration": `${motorSpinSec || 1}s` } as React.CSSProperties}
            >
              <path d="M -4 -23 L 4 -23 L 2 0 L -2 0 Z" fill={motorHot ? "#f59e0b" : "#38bdf8"} />
              <path d="M -4 23 L 4 23 L 2 0 L -2 0 Z" fill={motorHot ? "#f59e0b" : "#38bdf8"} />
              <path d="M -23 -4 L -23 4 L 0 2 L 0 -2 Z" fill={motorHot ? "#f59e0b" : "#38bdf8"} />
              <path d="M 23 -4 L 23 4 L 0 2 L 0 -2 Z" fill={motorHot ? "#f59e0b" : "#38bdf8"} />
            </g>
            <circle cx="0" cy="0" r="6" fill="#e2e8f0" />
          </g>
          <text x="64" y="112" textAnchor="middle" fill="#38bdf8" fontSize="11" fontWeight="800">
            {rpm} RPM • {motorTemp.toFixed(1)}°C
          </text>
          <text x="64" y="146" textAnchor="middle" fill={motorVib > 5.5 ? "#f87171" : "#94a3b8"} fontSize="10" fontWeight="700">
            Rung: {motorVib.toFixed(2)} mm/s • {motor?.metrics.currentAmp ?? 0}A
          </text>
          {motor?.lotoLocked && (
            <g transform="translate(15, -13)">
              <rect x="0" y="0" width="98" height="22" rx="6" fill="#f59e0b" stroke="#fef08a" strokeWidth="1.5" />
              <text x="49" y="15" textAnchor="middle" fill="#0f172a" fontSize="10" fontWeight="900">
                🔒 LOTO LOCKED
              </text>
            </g>
          )}
        </g>

        {/* 4. LINEAR CONTROL VALVE (VLV-01) */}
        <g
          transform="translate(526, 196)"
          role="button"
          tabIndex={0}
          aria-label="Mở bảng điều khiển Van giải nhiệt VLV-01"
          className="cursor-pointer focus:outline-none"
          onMouseMove={(e) => handleHover(valve, e)}
          onClick={() => valve && onSelectDevice?.(valve)}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && valve) {
              e.preventDefault();
              onSelectDevice?.(valve);
            }
          }}
        >
          {/* Actuator Stem & Diaphragm Dome */}
          <rect x="27" y="-14" width="34" height="14" rx="7" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.5" />
          <line x1="44" y1="0" x2="44" y2="10" stroke="#94a3b8" strokeWidth="3" />
          <rect x="0" y="8" width="88" height="84" rx="14" fill="#0f172a" stroke={valvePct > 0 ? "#38bdf8" : "#475569"} strokeWidth="2.5" />
          <polygon points="20,34 44,48 20,62" fill={valvePct > 0 ? "#06b6d4" : "#475569"} />
          <polygon points="68,34 44,48 68,62" fill={valvePct > 0 ? "#06b6d4" : "#475569"} />
          {/* Aperture bar */}
          <rect x="14" y="66" width="60" height="6" rx="3" fill="#1e293b" />
          <rect x="14" y="66" width={(Math.min(100, valvePct) / 100) * 60} height="6" rx="3" fill="#22d3ee" />
          <text x="44" y="24" textAnchor="middle" fill="#e2e8f0" fontSize="10" fontWeight="800">
            VAN VLV-01
          </text>
          <text x="44" y="86" textAnchor="middle" fill="#38bdf8" fontSize="11" fontWeight="800">
            MỞ {valvePct}%
          </text>
          {valve?.lotoLocked && (
            <g transform="translate(6, -12)">
              <rect x="0" y="0" width="76" height="19" rx="5" fill="#f59e0b" stroke="#fef08a" strokeWidth="1.2" />
              <text x="38" y="13" textAnchor="middle" fill="#0f172a" fontSize="9" fontWeight="900">
                🔒 LOTO
              </text>
            </g>
          )}
        </g>

        {/* 5. EXHAUST FAN & COOLING LOUVER (FAN-01) */}
        <g
          transform="translate(348, 252)"
          role="button"
          tabIndex={0}
          aria-label="Mở bảng điều khiển Quạt hút FAN-01"
          className="cursor-pointer focus:outline-none"
          onMouseMove={(e) => handleHover(fan, e)}
          onClick={() => fan && onSelectDevice?.(fan)}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && fan) {
              e.preventDefault();
              onSelectDevice?.(fan);
            }
          }}
        >
          <rect x="0" y="0" width="128" height="84" rx="14" fill="#0f172a" stroke={fanRunning ? "#10b981" : "#475569"} strokeWidth="2.5" />
          <g transform="translate(32, 42)">
            <circle cx="0" cy="0" r="21" fill="#1e293b" stroke="#334155" strokeWidth="1.5" />
            <g
              className={fanRunning ? "animate-scada-spin" : ""}
              style={{ "--spin-duration": "0.42s" } as React.CSSProperties}
            >
              <line x1="-15" y1="0" x2="15" y2="0" stroke={fanRunning ? "#34d399" : "#64748b"} strokeWidth="4" strokeLinecap="round" />
              <line x1="0" y1="-15" x2="0" y2="15" stroke={fanRunning ? "#34d399" : "#64748b"} strokeWidth="4" strokeLinecap="round" />
            </g>
          </g>
          <text x="88" y="34" textAnchor="middle" fill="#e2e8f0" fontSize="10" fontWeight="800">
            QUẠT FAN-01
          </text>
          <text x="88" y="54" textAnchor="middle" fill={fanRunning ? "#34d399" : "#94a3b8"} fontSize="11" fontWeight="800">
            {fanRunning ? `${fanRpm} RPM` : "STANDBY"}
          </text>
          {fan?.lotoLocked && (
            <g transform="translate(24, -10)">
              <rect x="0" y="0" width="80" height="19" rx="5" fill="#f59e0b" stroke="#fef08a" strokeWidth="1.2" />
              <text x="40" y="13" textAnchor="middle" fill="#0f172a" fontSize="9" fontWeight="900">
                🔒 LOTO
              </text>
            </g>
          )}
        </g>

        {/* 6. BEACON INDICATOR */}
        <g transform="translate(552, 62)">
          <circle
            cx="18"
            cy="18"
            r="16"
            fill={isLatchedSafe ? "#f59e0b" : hasCritical ? "#ef4444" : "#1e293b"}
            opacity={isLatchedSafe ? "0.35" : hasCritical ? "0.95" : "0.6"}
            stroke={isLatchedSafe ? "#fcd34d" : hasCritical ? "#fca5a5" : "#475569"}
            strokeWidth="2"
            className={hasCritical && !isLatchedSafe ? "animate-ping" : ""}
          />
          <circle cx="18" cy="18" r="10" fill={isLatchedSafe ? "#f59e0b" : hasCritical ? "#dc2626" : "#10b981"} />
          <text x="18" y="48" textAnchor="middle" fill={isLatchedSafe ? "#fcd34d" : hasCritical ? "#fca5a5" : "#94a3b8"} fontSize="10" fontWeight="800">
            {isLatchedSafe ? "LATCHED" : hasCritical ? "ALARM!" : "SAFE"}
          </text>
        </g>

        {/* ZONE B TELEMETRY PODS */}
        <g
          transform="translate(686, 54)"
          role="button"
          tabIndex={0}
          aria-label="Xem thông số Cảm biến Bụi mịn ENV-PM25"
          className="cursor-pointer focus:outline-none"
          onMouseMove={(e) => handleHover(pm25, e)}
          onClick={() => pm25 && onSelectDevice?.(pm25)}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && pm25) {
              e.preventDefault();
              onSelectDevice?.(pm25);
            }
          }}
        >
          <rect x="0" y="0" width="264" height="62" rx="12" fill="#0f172a" stroke="#1e293b" strokeWidth="2" />
          <text x="14" y="23" fill="#cbd5e1" fontSize="11" fontWeight="700">
            ENV-PM25 • Bụi mịn (QCVN 05 ≤ 50)
          </text>
          <text x="14" y="48" fill="#38bdf8" fontSize="17" fontWeight="800">
            {(pm25?.metrics.pm25UgM3 ?? 0).toFixed(1)} µg/m³
          </text>
          {pm25?.isHardwareLive && (
            <>
              <rect x="182" y="14" width="70" height="18" rx="9" fill="#065f46" />
              <text x="217" y="26" textAnchor="middle" fill="#6ee7b7" fontSize="9" fontWeight="800">
                ESP32 LIVE
              </text>
            </>
          )}
        </g>

        <g
          transform="translate(686, 130)"
          role="button"
          tabIndex={0}
          aria-label="Xem thông số Cảm biến Khí độc ENV-GAS"
          className="cursor-pointer focus:outline-none"
          onMouseMove={(e) => handleHover(gas, e)}
          onClick={() => gas && onSelectDevice?.(gas)}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && gas) {
              e.preventDefault();
              onSelectDevice?.(gas);
            }
          }}
        >
          <rect x="0" y="0" width="264" height="68" rx="12" fill="#0f172a" stroke={gasDanger ? "#ef4444" : "#1e293b"} strokeWidth="2.5" />
          <text x="14" y="23" fill={gasDanger ? "#fca5a5" : "#cbd5e1"} fontSize="11" fontWeight="700">
            ENV-GAS • Khí độc CO / NH3
          </text>
          <text x="14" y="49" fill={gasDanger ? "#f87171" : "#34d399"} fontSize="15" fontWeight="800">
            CO: {(gas?.metrics.coPpm ?? 0).toFixed(1)} ppm • NH3: {(gas?.metrics.nh3Ppm ?? 0).toFixed(1)} ppm
          </text>
        </g>

        <g
          transform="translate(686, 212)"
          role="button"
          tabIndex={0}
          aria-label="Xem thông số Trạm Nước thải ENV-WW"
          className="cursor-pointer focus:outline-none"
          onMouseMove={(e) => handleHover(ww, e)}
          onClick={() => ww && onSelectDevice?.(ww)}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && ww) {
              e.preventDefault();
              onSelectDevice?.(ww);
            }
          }}
        >
          <rect x="0" y="0" width="264" height="64" rx="12" fill="#0f172a" stroke="#1e293b" strokeWidth="2" />
          <text x="14" y="23" fill="#cbd5e1" fontSize="11" fontWeight="700">
            ENV-WW • Nước thải (QCVN 40 Cột A)
          </text>
          <text x="14" y="49" fill="#22d3ee" fontSize="16" fontWeight="800">
            pH: {(ww?.metrics.phLevel ?? 7.1).toFixed(2)} • {(ww?.metrics.wastewaterFlowLpm ?? 50).toFixed(0)} L/p
          </text>
        </g>

        <g
          transform="translate(686, 288)"
          role="button"
          tabIndex={0}
          aria-label="Xem thông số Kho lạnh ENV-COLD"
          className="cursor-pointer focus:outline-none"
          onMouseMove={(e) => handleHover(cold, e)}
          onClick={() => cold && onSelectDevice?.(cold)}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && cold) {
              e.preventDefault();
              onSelectDevice?.(cold);
            }
          }}
        >
          <rect x="0" y="0" width="264" height="58" rx="12" fill="#0f172a" stroke="#1e293b" strokeWidth="2" />
          <text x="14" y="22" fill="#cbd5e1" fontSize="11" fontWeight="700">
            ENV-COLD • Kho lạnh Bảo quản (-18°C)
          </text>
          <text x="14" y="44" fill="#60a5fa" fontSize="15" fontWeight="800">
            {(cold?.metrics.temperatureC ?? -18.4).toFixed(1)}°C • Độ ẩm {(cold?.metrics.humidityPct ?? 61).toFixed(0)}%
          </text>
        </g>
      </svg>

      {/* Interactive Frosted-Glass Hover Tooltip */}
      {hovered && (
        <div
          style={{ left: hovered.x, top: hovered.y }}
          className="pointer-events-none absolute z-30 w-56 rounded-xl border border-cyan-500/40 bg-slate-950/90 backdrop-blur-md p-3 shadow-2xl text-xs space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono font-extrabold text-cyan-400">{hovered.device.deviceCode}</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">
              {hovered.device.status}
            </span>
          </div>
          <p className="font-bold text-slate-100 truncate">{hovered.device.name}</p>
          <div className="space-y-0.5 text-[11px] font-mono tabular-nums">
            {Object.entries(hovered.device.metrics).map(([k, v]) => {
              const meta = METRIC_DISPLAY[k] ?? { label: k, unit: "" };
              return (
                <div key={k} className="flex justify-between text-slate-300">
                  <span>{meta.label}:</span>
                  <strong className="text-white">
                    {v} {meta.unit}
                  </strong>
                </div>
              );
            })}
          </div>
          <p className="text-[10px] text-cyan-400 pt-1 border-t border-slate-800">
            Bấm trực tiếp để mở bảng điều khiển nhanh →
          </p>
        </div>
      )}
    </div>
  );
});
