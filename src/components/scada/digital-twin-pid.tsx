"use client";

import * as React from "react";
import type { PlantSnapshot } from "@/server/engine/plant-engine";

export function DigitalTwinPid({ snapshot }: { snapshot: PlantSnapshot }) {
  const motor = snapshot.devices.find((d) => d.deviceCode === "MTR-01");
  const pump = snapshot.devices.find((d) => d.deviceCode === "PMP-01");
  const valve = snapshot.devices.find((d) => d.deviceCode === "VLV-01");
  const fan = snapshot.devices.find((d) => d.deviceCode === "FAN-01");
  const gas = snapshot.devices.find((d) => d.deviceCode === "ENV-GAS");
  const pm25 = snapshot.devices.find((d) => d.deviceCode === "ENV-PM25");
  const ww = snapshot.devices.find((d) => d.deviceCode === "ENV-WW");

  const rpm = motor?.metrics.rpm ?? 0;
  const motorTemp = motor?.metrics.temperatureC ?? 0;
  const motorVib = motor?.metrics.vibrationMmS ?? 0;
  const motorRunning = rpm > 30;
  const motorSpinSec = motorRunning ? Math.max(0.25, 1400 / Math.max(200, rpm) * 0.7) : 0;

  const tankLevel = Math.max(10, Math.min(95, pump?.metrics.tankLevelPct ?? 60));
  const pressure = pump?.metrics.pressureBar ?? 0;
  const flowRate = pump?.metrics.flowRateLpm ?? 0;
  const pumpRunning = Boolean(pump?.controlState.powerOn) && !snapshot.eStopActive;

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

  return (
    <div className="rounded-2xl border bg-slate-950 text-slate-100 p-4 shadow-xl overflow-hidden relative">
      <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-cyan-400 animate-pulse" />
          <span className="text-xs font-bold uppercase tracking-wider text-cyan-400">
            Sơ đồ P&amp;ID Digital Twin — Thời gian thực (SSE 1s)
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono">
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
          <span className="text-slate-400">
            {new Date(snapshot.timestamp).toLocaleTimeString("vi-VN")}
          </span>
        </div>
      </div>

      <svg
        viewBox="0 0 960 360"
        className="w-full h-auto rounded-xl bg-slate-900/90 border border-slate-800"
      >
        <defs>
          <pattern id="pidGrid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#1e293b" strokeWidth="0.8" />
          </pattern>
          <linearGradient id="tankLiquid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={motorHot ? "#f59e0b" : "#06b6d4"} stopOpacity="0.85" />
            <stop offset="100%" stopColor="#0284c7" stopOpacity="0.95" />
          </linearGradient>
        </defs>

        <rect width="960" height="360" fill="url(#pidGrid)" />

        {/* Zone Dividers */}
        <rect x="14" y="14" width="625" height="332" rx="14" fill="none" stroke="#1e3a5f" strokeWidth="1.5" strokeDasharray="6 4" />
        <text x="28" y="34" fill="#38bdf8" fontSize="11" fontWeight="700">
          PHÂN KHU A: DÂY CHUYỀN ĐỘNG LỰC &amp; ÁP SUẤT
        </text>

        <rect x="652" y="14" width="294" height="332" rx="14" fill="none" stroke="#1e463a" strokeWidth="1.5" strokeDasharray="6 4" />
        <text x="666" y="34" fill="#34d399" fontSize="11" fontWeight="700">
          PHÂN KHU B: QUAN TRẮC MÔI TRƯỜNG
        </text>

        {/* PIPELINES */}
        {/* Pipe: Tank -> Pump -> Motor Cooling -> Valve -> Wastewater */}
        <path
          d="M 150 240 L 245 240 L 245 145 L 350 145"
          fill="none"
          stroke="#1e293b"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M 150 240 L 245 240 L 245 145 L 350 145"
          fill="none"
          stroke={pumpRunning ? "#06b6d4" : "#334155"}
          strokeWidth="5"
          className={pumpRunning ? "animate-pipe-flow" : ""}
        />

        {/* Pipe: Motor -> Valve -> Out */}
        <path
          d="M 455 145 L 555 145 L 555 245 L 680 245"
          fill="none"
          stroke="#1e293b"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M 455 145 L 555 145 L 555 245 L 680 245"
          fill="none"
          stroke={valvePct > 0 && (pumpRunning || motorRunning) ? "#38bdf8" : "#334155"}
          strokeWidth="5"
          className={valvePct > 0 && (pumpRunning || motorRunning) ? "animate-pipe-flow" : ""}
        />

        {/* 1. TANK (PMP-01 Bồn Áp suất) */}
        <g transform="translate(45, 95)">
          <rect x="0" y="0" width="105" height="185" rx="14" fill="#0f172a" stroke="#334155" strokeWidth="2.5" />
          {/* Dynamic Liquid Level */}
          <rect
            x="4"
            y={180 - (tankLevel / 100) * 168}
            width="97"
            height={(tankLevel / 100) * 168}
            rx="10"
            fill="url(#tankLiquid)"
            style={{ transition: "all 0.6s ease" }}
          />
          <text x="52" y="24" textAnchor="middle" fill="#e2e8f0" fontSize="11" fontWeight="700">
            BỒN THANH TRÙNG
          </text>
          <text x="52" y="105" textAnchor="middle" fill="#ffffff" fontSize="18" fontWeight="800">
            {tankLevel.toFixed(0)}%
          </text>
          <text x="52" y="125" textAnchor="middle" fill="#bae6fd" fontSize="11" fontWeight="600">
            {pressure.toFixed(2)} Bar
          </text>
          <text x="52" y="204" textAnchor="middle" fill="#94a3b8" fontSize="10" fontWeight="700">
            PMP-01 • {flowRate.toFixed(0)} L/phút
          </text>
          {pump?.lotoLocked && (
            <g transform="translate(8, 138)">
              <rect x="0" y="0" width="88" height="22" rx="6" fill="#f59e0b" stroke="#fef08a" strokeWidth="1.5" />
              <text x="44" y="15" textAnchor="middle" fill="#0f172a" fontSize="10" fontWeight="900">
                🔒 LOTO LOCKED
              </text>
            </g>
          )}
        </g>

        {/* 2. PUMP IMPELLER (on pipe) */}
        <g transform="translate(245, 240)">
          <circle cx="0" cy="0" r="24" fill="#0f172a" stroke={pumpRunning ? "#06b6d4" : "#475569"} strokeWidth="3" />
          <g
            className={pumpRunning ? "animate-scada-spin" : ""}
            style={{ "--spin-duration": "0.9s" } as React.CSSProperties}
          >
            <line x1="-13" y1="0" x2="13" y2="0" stroke={pumpRunning ? "#22d3ee" : "#64748b"} strokeWidth="4" strokeLinecap="round" />
            <line x1="0" y1="-13" x2="0" y2="13" stroke={pumpRunning ? "#22d3ee" : "#64748b"} strokeWidth="4" strokeLinecap="round" />
          </g>
          <text x="0" y="38" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontWeight="700">
            {pumpRunning ? "BƠM: ON" : "BƠM: OFF"}
          </text>
        </g>

        {/* 3. MAIN MOTOR & VFD (MTR-01) */}
        <g transform="translate(345, 82)">
          <rect
            x="0"
            y="0"
            width="125"
            height="125"
            rx="16"
            fill="#0f172a"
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
          <text x="62" y="20" textAnchor="middle" fill="#f8fafc" fontSize="11" fontWeight="800">
            MTR-01 • VFD
          </text>
          {/* Spinning Rotor Blades */}
          <g transform="translate(62, 63)">
            <circle cx="0" cy="0" r="28" fill="#1e293b" stroke="#334155" strokeWidth="2" />
            <g
              className={motorRunning ? "animate-scada-spin" : ""}
              style={{ "--spin-duration": `${motorSpinSec || 1}s` } as React.CSSProperties}
            >
              <path d="M -4 -22 L 4 -22 L 2 0 L -2 0 Z" fill={motorHot ? "#f59e0b" : "#38bdf8"} />
              <path d="M -4 22 L 4 22 L 2 0 L -2 0 Z" fill={motorHot ? "#f59e0b" : "#38bdf8"} />
              <path d="M -22 -4 L -22 4 L 0 2 L 0 -2 Z" fill={motorHot ? "#f59e0b" : "#38bdf8"} />
              <path d="M 22 -4 L 22 4 L 0 2 L 0 -2 Z" fill={motorHot ? "#f59e0b" : "#38bdf8"} />
            </g>
            <circle cx="0" cy="0" r="6" fill="#e2e8f0" />
          </g>
          <text x="62" y="109" textAnchor="middle" fill="#38bdf8" fontSize="11" fontWeight="700">
            {rpm} RPM • {motorTemp.toFixed(1)}°C
          </text>
          <text x="62" y="143" textAnchor="middle" fill={motorVib > 5.5 ? "#f87171" : "#94a3b8"} fontSize="10" fontWeight="700">
            Rung: {motorVib.toFixed(2)} mm/s • {motor?.metrics.currentAmp ?? 0}A
          </text>
          {motor?.lotoLocked && (
            <g transform="translate(13, -12)">
              <rect x="0" y="0" width="98" height="22" rx="6" fill="#f59e0b" stroke="#fef08a" strokeWidth="1.5" />
              <text x="49" y="15" textAnchor="middle" fill="#0f172a" fontSize="10" fontWeight="900">
                🔒 LOTO LOCKED
              </text>
            </g>
          )}
        </g>

        {/* 4. SOLENOID VALVE (VLV-01) */}
        <g transform="translate(515, 195)">
          <rect x="0" y="0" width="82" height="82" rx="14" fill="#0f172a" stroke={valvePct > 0 ? "#38bdf8" : "#475569"} strokeWidth="2.5" />
          <polygon points="18,28 41,41 18,54" fill={valvePct > 0 ? "#06b6d4" : "#475569"} />
          <polygon points="64,28 41,41 64,54" fill={valvePct > 0 ? "#06b6d4" : "#475569"} />
          <text x="41" y="18" textAnchor="middle" fill="#e2e8f0" fontSize="10" fontWeight="700">
            VAN VLV-01
          </text>
          <text x="41" y="72" textAnchor="middle" fill="#38bdf8" fontSize="12" fontWeight="800">
            MỞ {valvePct}%
          </text>
          {valve?.lotoLocked && (
            <g transform="translate(3, -12)">
              <rect x="0" y="0" width="76" height="19" rx="5" fill="#f59e0b" stroke="#fef08a" strokeWidth="1.2" />
              <text x="38" y="13" textAnchor="middle" fill="#0f172a" fontSize="9" fontWeight="900">
                🔒 LOTO
              </text>
            </g>
          )}
        </g>

        {/* 5. EXHAUST FAN (FAN-01) */}
        <g transform="translate(345, 245)">
          <rect x="0" y="0" width="125" height="82" rx="14" fill="#0f172a" stroke={fanRunning ? "#10b981" : "#475569"} strokeWidth="2.5" />
          <g transform="translate(32, 41)">
            <circle cx="0" cy="0" r="20" fill="#1e293b" stroke="#334155" strokeWidth="1.5" />
            <g
              className={fanRunning ? "animate-scada-spin" : ""}
              style={{ "--spin-duration": "0.45s" } as React.CSSProperties}
            >
              <line x1="-14" y1="0" x2="14" y2="0" stroke={fanRunning ? "#34d399" : "#64748b"} strokeWidth="4" strokeLinecap="round" />
              <line x1="0" y1="-14" x2="0" y2="14" stroke={fanRunning ? "#34d399" : "#64748b"} strokeWidth="4" strokeLinecap="round" />
            </g>
          </g>
          <text x="86" y="34" textAnchor="middle" fill="#e2e8f0" fontSize="10" fontWeight="700">
            QUẠT FAN-01
          </text>
          <text x="86" y="52" textAnchor="middle" fill={fanRunning ? "#34d399" : "#94a3b8"} fontSize="11" fontWeight="800">
            {fanRunning ? `${fanRpm} RPM` : "STANDBY"}
          </text>
          {fan?.lotoLocked && (
            <g transform="translate(22, -10)">
              <rect x="0" y="0" width="80" height="19" rx="5" fill="#f59e0b" stroke="#fef08a" strokeWidth="1.2" />
              <text x="40" y="13" textAnchor="middle" fill="#0f172a" fontSize="9" fontWeight="900">
                🔒 LOTO
              </text>
            </g>
          )}
        </g>

        {/* 6. RED WARNING BEACON / LATCHED INDICATOR */}
        <g transform="translate(540, 62)">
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
          <text x="18" y="48" textAnchor="middle" fill={isLatchedSafe ? "#fcd34d" : hasCritical ? "#fca5a5" : "#94a3b8"} fontSize="10" fontWeight="700">
            {isLatchedSafe ? "LATCHED" : hasCritical ? "ALARM!" : "SAFE"}
          </text>
        </g>

        {/* ZONE B ENVIRONMENTAL PODS */}
        {/* PM2.5 */}
        <g transform="translate(672, 55)">
          <rect x="0" y="0" width="256" height="60" rx="12" fill="#0f172a" stroke="#1e293b" strokeWidth="2" />
          <text x="14" y="23" fill="#94a3b8" fontSize="10" fontWeight="700">
            ENV-PM25 • Bụi mịn (QCVN 05 / OSHA ≤ 50)
          </text>
          <text x="14" y="45" fill="#38bdf8" fontSize="16" fontWeight="800">
            {(pm25?.metrics.pm25UgM3 ?? 0).toFixed(1)} µg/m³
          </text>
          {pm25?.isHardwareLive && (
            <rect x="172" y="14" width="72" height="18" rx="9" fill="#065f46" />
          )}
          {pm25?.isHardwareLive && (
            <text x="208" y="26" textAnchor="middle" fill="#6ee7b7" fontSize="9" fontWeight="800">
              ESP32 LIVE
            </text>
          )}
        </g>

        {/* CO / NH3 Gas */}
        <g transform="translate(672, 128)">
          <rect
            x="0"
            y="0"
            width="256"
            height="66"
            rx="12"
            fill="#0f172a"
            stroke={gasDanger ? "#ef4444" : "#1e293b"}
            strokeWidth="2.5"
          />
          <text x="14" y="22" fill={gasDanger ? "#fca5a5" : "#94a3b8"} fontSize="10" fontWeight="700">
            ENV-GAS • Khí độc CO / NH3
          </text>
          <text x="14" y="47" fill={gasDanger ? "#f87171" : "#34d399"} fontSize="15" fontWeight="800">
            CO: {(gas?.metrics.coPpm ?? 0).toFixed(1)} ppm • NH3: {(gas?.metrics.nh3Ppm ?? 0).toFixed(1)} ppm
          </text>
          {gas?.isHardwareLive && (
            <text x="208" y="22" textAnchor="middle" fill="#6ee7b7" fontSize="9" fontWeight="800">
              ● ESP32
            </text>
          )}
        </g>

        {/* Wastewater pH */}
        <g transform="translate(672, 208)">
          <rect x="0" y="0" width="256" height="118" rx="12" fill="#0f172a" stroke="#1e293b" strokeWidth="2" />
          <text x="14" y="23" fill="#94a3b8" fontSize="10" fontWeight="700">
            ENV-WW • Nước thải (QCVN 40:2011 Cột A)
          </text>
          <text x="14" y="50" fill="#22d3ee" fontSize="18" fontWeight="800">
            pH: {(ww?.metrics.phLevel ?? 7.1).toFixed(2)} • {(ww?.metrics.wastewaterFlowLpm ?? 50).toFixed(0)} L/p
          </text>
          <line x1="14" y1="68" x2="242" y2="68" stroke="#1e293b" strokeWidth="1" />
          <text x="14" y="88" fill="#94a3b8" fontSize="10" fontWeight="700">
            ENV-COLD • Kho lạnh Công nghiệp
          </text>
          <text x="14" y="106" fill="#60a5fa" fontSize="13" fontWeight="800">
            {(snapshot.devices.find((d) => d.deviceCode === "ENV-COLD")?.metrics.temperatureC ?? -18.4).toFixed(1)}°C • Độ ẩm {(snapshot.devices.find((d) => d.deviceCode === "ENV-COLD")?.metrics.humidityPct ?? 61).toFixed(0)}%
          </text>
        </g>
      </svg>
    </div>
  );
}
