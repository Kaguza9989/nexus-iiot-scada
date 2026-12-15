"use client";

import * as React from "react";
import type { DeviceSnapshotItem, PlantSnapshot } from "@/server/engine/plant-engine";

export const FactoryFloorMap = React.memo(function FactoryFloorMap({
  snapshot,
  onSelectDevice,
}: {
  snapshot: PlantSnapshot;
  onSelectDevice?: (device: DeviceSnapshotItem) => void;
}) {
  const motor = snapshot.devices.find((d) => d.deviceCode === "MTR-01");
  const pump = snapshot.devices.find((d) => d.deviceCode === "PMP-01");
  const valve = snapshot.devices.find((d) => d.deviceCode === "VLV-01");
  const fan = snapshot.devices.find((d) => d.deviceCode === "FAN-01");
  const cold = snapshot.devices.find((d) => d.deviceCode === "ENV-COLD");
  const gas = snapshot.devices.find((d) => d.deviceCode === "ENV-GAS");
  const pm25 = snapshot.devices.find((d) => d.deviceCode === "ENV-PM25");
  const ww = snapshot.devices.find((d) => d.deviceCode === "ENV-WW");

  const motorTemp = motor?.metrics.temperatureC ?? 62;
  const coldTemp = cold?.metrics.temperatureC ?? -18.6;
  const coPpm = gas?.metrics.coPpm ?? 8.2;
  const phVal = ww?.metrics.phLevel ?? 7.12;

  const heatHot = motorTemp >= 82;
  const gasAlert = coPpm > 30 || (gas?.metrics.nh3Ppm ?? 0) > 25;

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950/95 text-slate-100 p-4 shadow-2xl space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400 animate-pulse" />
          <span className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
            Mặt bằng Phân xưởng 2.5D &amp; Bản đồ Nhiệt / Khí thải (VSIP-02 Floor Heatmap)
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-cyan-400" /> Lạnh / Bình thường
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Gia nhiệt
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Cảnh báo Nhiệt / Khí
          </span>
        </div>
      </div>

      <svg
        viewBox="0 0 980 375"
        className="w-full h-auto rounded-xl bg-slate-900 border border-slate-800"
      >
        <defs>
          <radialGradient id="motorHeatAura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={heatHot ? "#ef4444" : "#f59e0b"} stopOpacity={heatHot ? "0.55" : "0.28"} />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="coldCryoAura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="hseGasAura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={gasAlert ? "#ef4444" : "#10b981"} stopOpacity={gasAlert ? "0.55" : "0.25"} />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Isometric/2.5D Architectural Rooms */}
        {/* Zone 1: Khu Nguyên liệu & Bồn Thanh trùng */}
        <g transform="translate(20, 20)">
          <rect width="235" height="335" rx="16" fill="#0b1628" stroke="#1e3a5f" strokeWidth="2" />
          <text x="16" y="28" fill="#38bdf8" fontSize="11" fontWeight="800">
            1. KHU NGUYÊN LIỆU &amp; BỒN ÁP SUẤT
          </text>
          <g
            transform="translate(26, 68)"
            role="button"
            tabIndex={0}
            aria-label="Mở bảng điều khiển PMP-01 Bồn Thanh trùng"
            className="cursor-pointer focus:outline-none"
            onClick={() => pump && onSelectDevice?.(pump)}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && pump) {
                e.preventDefault();
                onSelectDevice?.(pump);
              }
            }}
          >
            <rect width="182" height="190" rx="14" fill="#111f36" stroke={pump?.lotoLocked ? "#f59e0b" : "#06b6d4"} strokeWidth="2" />
            <text x="91" y="34" textAnchor="middle" fill="#e2e8f0" fontSize="12" fontWeight="800">
              PMP-01 Bồn Thanh trùng
            </text>
            <text x="91" y="88" textAnchor="middle" fill="#22d3ee" fontSize="26" fontWeight="900">
              {(pump?.metrics.tankLevelPct ?? 0).toFixed(0)}%
            </text>
            <text x="91" y="114" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="700">
              Áp suất: {(pump?.metrics.pressureBar ?? 0).toFixed(2)} Bar
            </text>
            <text x="91" y="136" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="700">
              Lưu lượng: {(pump?.metrics.flowRateLpm ?? 0).toFixed(0)} L/p
            </text>
            <text x="91" y="170" textAnchor="middle" fill={pump?.lotoLocked ? "#f59e0b" : "#34d399"} fontSize="10" fontWeight="800">
              {pump?.lotoLocked ? "🔒 LOTO LOCKED" : `● ${pump?.status}`}
            </text>
          </g>
        </g>

        {/* Zone 2: Khu Chế biến & Động lực (Thermal Heatmap) */}
        <g transform="translate(270, 20)">
          <rect width="340" height="335" rx="16" fill="#0f172a" stroke={heatHot ? "#ef4444" : "#334155"} strokeWidth="2" />
          <circle cx="170" cy="145" r="135" fill="url(#motorHeatAura)" />
          <text x="16" y="28" fill="#fbbf24" fontSize="11" fontWeight="800">
            2. KHU CHẾ BIẾN &amp; ĐỘNG LỰC CHÍNH
          </text>

          <g
            transform="translate(24, 58)"
            role="button"
            tabIndex={0}
            aria-label="Mở bảng điều khiển MTR-01 Động cơ"
            className="cursor-pointer focus:outline-none"
            onClick={() => motor && onSelectDevice?.(motor)}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && motor) {
                e.preventDefault();
                onSelectDevice?.(motor);
              }
            }}
          >
            <rect width="142" height="122" rx="12" fill="#0f172a" fillOpacity="0.88" stroke={heatHot ? "#ef4444" : "#10b981"} strokeWidth="2" />
            <text x="71" y="24" textAnchor="middle" fill="#f8fafc" fontSize="11" fontWeight="800">
              MTR-01 Động cơ
            </text>
            <text x="71" y="60" textAnchor="middle" fill={heatHot ? "#f87171" : "#fbbf24"} fontSize="22" fontWeight="900">
              {motorTemp.toFixed(1)}°C
            </text>
            <text x="71" y="84" textAnchor="middle" fill="#38bdf8" fontSize="11" fontWeight="700">
              {motor?.metrics.rpm ?? 0} RPM • {motor?.metrics.vibrationMmS ?? 0} mm/s
            </text>
            <text x="71" y="106" textAnchor="middle" fill={motor?.lotoLocked ? "#f59e0b" : "#94a3b8"} fontSize="10" fontWeight="800">
              {motor?.lotoLocked ? "🔒 LOTO" : motor?.status}
            </text>
          </g>

          <g
            transform="translate(178, 58)"
            role="button"
            tabIndex={0}
            aria-label="Mở bảng điều khiển VLV-01 Van PID"
            className="cursor-pointer focus:outline-none"
            onClick={() => valve && onSelectDevice?.(valve)}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && valve) {
                e.preventDefault();
                onSelectDevice?.(valve);
              }
            }}
          >
            <rect width="138" height="122" rx="12" fill="#0f172a" fillOpacity="0.88" stroke="#06b6d4" strokeWidth="2" />
            <text x="69" y="24" textAnchor="middle" fill="#f8fafc" fontSize="11" fontWeight="800">
              VLV-01 Van PID
            </text>
            <text x="69" y="62" textAnchor="middle" fill="#22d3ee" fontSize="22" fontWeight="900">
              {valve?.metrics.valveOpenPct ?? 0}%
            </text>
            <text x="69" y="86" textAnchor="middle" fill="#94a3b8" fontSize="10" fontWeight="700">
              {snapshot.pid?.enabled ? "PID Auto-Control" : "Manual Setpoint"}
            </text>
          </g>

          <g
            transform="translate(24, 196)"
            role="button"
            tabIndex={0}
            aria-label="Mở bảng điều khiển FAN-01 Hệ thống Thông gió"
            className="cursor-pointer focus:outline-none"
            onClick={() => fan && onSelectDevice?.(fan)}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && fan) {
                e.preventDefault();
                onSelectDevice?.(fan);
              }
            }}
          >
            <rect width="292" height="112" rx="12" fill="#0f172a" fillOpacity="0.88" stroke={fan?.controlState.powerOn ? "#10b981" : "#475569"} strokeWidth="2" />
            <text x="146" y="28" textAnchor="middle" fill="#e2e8f0" fontSize="11" fontWeight="800">
              FAN-01 Hệ thống Thông gió &amp; Hút khí khẩn cấp
            </text>
            <text x="146" y="64" textAnchor="middle" fill={fan?.controlState.powerOn ? "#34d399" : "#94a3b8"} fontSize="20" fontWeight="900">
              {fan?.metrics.rpm ?? 0} RPM ({fan?.status})
            </text>
            <text x="146" y="90" textAnchor="middle" fill="#64748b" fontSize="10">
              Bấm vào khối thiết bị để mở bảng điều khiển &amp; LOTO
            </text>
          </g>
        </g>

        {/* Zone 3: Kho lạnh Bảo quản -18°C */}
        <g transform="translate(625, 20)">
          <rect width="335" height="160" rx="16" fill="#091628" stroke="#1d4ed8" strokeWidth="2" />
          <circle cx="167" cy="85" r="95" fill="url(#coldCryoAura)" />
          <text x="16" y="26" fill="#60a5fa" fontSize="11" fontWeight="800">
            3. KHO LẠNH BẢO QUẢN THÀNH PHẨM (-18°C)
          </text>
          <g
            transform="translate(20, 42)"
            role="button"
            tabIndex={0}
            aria-label="Mở bảng điều khiển ENV-COLD Kho lạnh"
            className="cursor-pointer focus:outline-none"
            onClick={() => cold && onSelectDevice?.(cold)}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && cold) {
                e.preventDefault();
                onSelectDevice?.(cold);
              }
            }}
          >
            <rect width="295" height="98" rx="12" fill="#0f172a" fillOpacity="0.85" stroke="#3b82f6" strokeWidth="1.5" />
            <text x="147" y="26" textAnchor="middle" fill="#cbd5e1" fontSize="11" fontWeight="700">
              ENV-COLD • Nhiệt độ Buồng lạnh Chuẩn TCVN
            </text>
            <text x="147" y="62" textAnchor="middle" fill="#60a5fa" fontSize="24" fontWeight="900">
              {coldTemp.toFixed(1)}°C • {(cold?.metrics.humidityPct ?? 61).toFixed(0)}% RH
            </text>
            <text x="147" y="84" textAnchor="middle" fill="#38bdf8" fontSize="10" fontWeight="700">
              Công suất máy nén: {snapshot.energy.coldRoomKw} kW
            </text>
          </g>
        </g>

        {/* Zone 4: Trạm Xử lý Nước thải & HSE */}
        <g transform="translate(625, 195)">
          <rect width="335" height="160" rx="16" fill="#081b18" stroke={gasAlert ? "#ef4444" : "#047857"} strokeWidth="2" />
          <circle cx="167" cy="85" r="95" fill="url(#hseGasAura)" />
          <text x="16" y="26" fill="#34d399" fontSize="11" fontWeight="800">
            4. TRẠM NƯỚC THẢI QCVN 40 &amp; AN TOÀN KHÍ HSE
          </text>
          <g
            transform="translate(18, 42)"
            role="button"
            tabIndex={0}
            aria-label="Mở bảng điều khiển ENV-WW Trạm Nước thải"
            className="cursor-pointer focus:outline-none"
            onClick={() => ww && onSelectDevice?.(ww)}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && ww) {
                e.preventDefault();
                onSelectDevice?.(ww);
              }
            }}
          >
            <rect width="142" height="98" rx="12" fill="#0f172a" fillOpacity="0.85" stroke="#06b6d4" strokeWidth="1.5" />
            <text x="71" y="24" textAnchor="middle" fill="#94a3b8" fontSize="10" fontWeight="700">
              ENV-WW (Cột A)
            </text>
            <text x="71" y="56" textAnchor="middle" fill="#22d3ee" fontSize="20" fontWeight="900">
              pH {phVal.toFixed(2)}
            </text>
            <text x="71" y="80" textAnchor="middle" fill="#cbd5e1" fontSize="10">
              {(ww?.metrics.wastewaterFlowLpm ?? 52).toFixed(0)} L/phút
            </text>
          </g>

          <g
            transform="translate(174, 42)"
            role="button"
            tabIndex={0}
            aria-label="Mở bảng điều khiển ENV-GAS Cảm biến Khí và Bụi mịn"
            className="cursor-pointer focus:outline-none"
            onClick={() => gas && onSelectDevice?.(gas)}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && gas) {
                e.preventDefault();
                onSelectDevice?.(gas);
              }
            }}
          >
            <rect width="142" height="98" rx="12" fill="#0f172a" fillOpacity="0.85" stroke={gasAlert ? "#ef4444" : "#10b981"} strokeWidth="1.5" />
            <text x="71" y="24" textAnchor="middle" fill="#94a3b8" fontSize="10" fontWeight="700">
              ENV-GAS &amp; PM2.5
            </text>
            <text x="71" y="52" textAnchor="middle" fill={gasAlert ? "#f87171" : "#34d399"} fontSize="14" fontWeight="800">
              CO {coPpm.toFixed(1)} ppm
            </text>
            <text x="71" y="76" textAnchor="middle" fill="#38bdf8" fontSize="11" fontWeight="700">
              PM2.5: {(pm25?.metrics.pm25UgM3 ?? 24.5).toFixed(1)} µg/m³
            </text>
          </g>
        </g>
      </svg>
    </div>
  );
});
