import { prisma } from "@/lib/prisma";
import { QCVN_THRESHOLDS } from "@/lib/utils";
import { plantEngine } from "@/server/engine/plant-engine";

export const AnalyticsService = {
  async getPredictiveAndTelemetry() {
    await plantEngine.ensureInitialized();

    const [motorDev, pumpDev, pmDev, gasDev, wwDev, coldDev, criticalAlarms] =
      await Promise.all([
        prisma.device.findUnique({ where: { deviceCode: "MTR-01" } }),
        prisma.device.findUnique({ where: { deviceCode: "PMP-01" } }),
        prisma.device.findUnique({ where: { deviceCode: "ENV-PM25" } }),
        prisma.device.findUnique({ where: { deviceCode: "ENV-GAS" } }),
        prisma.device.findUnique({ where: { deviceCode: "ENV-WW" } }),
        prisma.device.findUnique({ where: { deviceCode: "ENV-COLD" } }),
        prisma.alarmEvent.count({ where: { severity: "CRITICAL" } }),
      ]);

    const [motorSeries, pumpSeries, pmSeries, gasSeries, wwSeries] = await Promise.all([
      motorDev
        ? prisma.telemetryReading.findMany({
            where: { deviceId: motorDev.id },
            orderBy: { recordedAt: "desc" },
            take: 36,
          })
        : Promise.resolve([]),
      pumpDev
        ? prisma.telemetryReading.findMany({
            where: { deviceId: pumpDev.id },
            orderBy: { recordedAt: "desc" },
            take: 36,
          })
        : Promise.resolve([]),
      pmDev
        ? prisma.telemetryReading.findMany({
            where: { deviceId: pmDev.id },
            orderBy: { recordedAt: "desc" },
            take: 36,
          })
        : Promise.resolve([]),
      gasDev
        ? prisma.telemetryReading.findMany({
            where: { deviceId: gasDev.id },
            orderBy: { recordedAt: "desc" },
            take: 36,
          })
        : Promise.resolve([]),
      wwDev
        ? prisma.telemetryReading.findMany({
            where: { deviceId: wwDev.id },
            orderBy: { recordedAt: "desc" },
            take: 36,
          })
        : Promise.resolve([]),
    ]);

    const motorAsc = motorSeries.slice().reverse();
    const pumpAsc = pumpSeries.slice().reverse();
    const pmAsc = pmSeries.slice().reverse();
    const gasAsc = gasSeries.slice().reverse();
    const wwAsc = wwSeries.slice().reverse();

    const timeSeries = motorAsc.map((m, idx) => {
      const p = pumpAsc[idx];
      const pm = pmAsc[idx];
      const g = gasAsc[idx];
      const w = wwAsc[idx];
      return {
        time: new Date(m.recordedAt).toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
        temperatureC: m.temperatureC ?? 0,
        vibrationMmS: m.vibrationMmS ?? 0,
        rpm: m.rpm ?? 0,
        pressureBar: p?.pressureBar ?? 0,
        flowRateLpm: p?.flowRateLpm ?? 0,
        pm25UgM3: pm?.pm25UgM3 ?? 0,
        coPpm: g?.coPpm ?? 0,
        phLevel: w?.phLevel ?? 7.0,
      };
    });

    // Predictive Maintenance (ISO 10816 + Z-Score Anomaly + Thermal Slope)
    const vibValues = motorAsc.map((r) => r.vibrationMmS ?? 0).filter((v) => v > 0);
    const tempValues = motorAsc.map((r) => r.temperatureC ?? 0).filter((v) => v > 0);

    const latestVib = vibValues[vibValues.length - 1] ?? 2.2;
    const latestTemp = tempValues[tempValues.length - 1] ?? 62;
    const meanVib =
      vibValues.length > 0
        ? vibValues.reduce((s, v) => s + v, 0) / vibValues.length
        : 2.2;
    const stdVib =
      vibValues.length > 1
        ? Math.sqrt(
            vibValues.reduce((s, v) => s + Math.pow(v - meanVib, 2), 0) /
              vibValues.length
          )
        : 0.3;
    const zScoreVib = stdVib > 0.05 ? Number(((latestVib - meanVib) / stdVib).toFixed(2)) : 0;

    const firstTemp = tempValues[0] ?? latestTemp;
    const thermalSlope = Number(((latestTemp - firstTemp) / Math.max(1, tempValues.length / 6)).toFixed(2));

    let bearingHealthPct = Math.round(
      100 - Math.max(0, (latestVib - 1.8) * 10.5) - Math.max(0, (latestTemp - 65) * 1.1)
    );
    bearingHealthPct = Math.max(12, Math.min(99, bearingHealthPct));

    const isoZone =
      latestVib >= 7.1
        ? "ZONE_D_CRITICAL"
        : latestVib >= 4.5
        ? "ZONE_C_WARNING"
        : latestVib >= 2.8
        ? "ZONE_B_SATISFACTORY"
        : "ZONE_A_GOOD";

    const estimatedRulHours =
      bearingHealthPct >= 85
        ? 1420
        : bearingHealthPct >= 65
        ? 480
        : bearingHealthPct >= 40
        ? 96
        : 14;

    const predictiveSummary =
      bearingHealthPct < 60 || latestVib >= 6.0
        ? "PHÁT HIỆN BẤT THƯỜNG SỚM: Biên độ rung vượt chuẩn ISO 10816, có dấu hiệu mòn vòng bi hoặc lệch trục. Khuyến nghị bảo trì trong 24h tới."
        : bearingHealthPct < 80
        ? "CẦN THEO DÕI: Độ rung và nhiệt độ tăng nhẹ. Hệ thống tiếp tục giám sát chu kỳ sóng."
        : "TRẠNG THÁI TỐI ƯU: Vòng bi và cuộn dây động cơ vận hành ổn định trong dải an toàn.";

    // OEE Calculation
    const totalMotorSamples = Math.max(1, motorAsc.length);
    const runningSamples = motorAsc.filter((m) => (m.rpm ?? 0) > 100).length;
    const availabilityPct = Math.round((runningSamples / totalMotorSamples) * 100);

    const activeRpms = motorAsc.map((m) => m.rpm ?? 0).filter((r) => r > 100);
    const avgActiveRpm =
      activeRpms.length > 0
        ? activeRpms.reduce((s, v) => s + v, 0) / activeRpms.length
        : 1260;
    const performancePct = Math.min(100, Math.round((avgActiveRpm / 1500) * 100));

    const inSpecSamples = motorAsc.filter(
      (m) => (m.temperatureC ?? 60) <= 85 && (m.vibrationMmS ?? 2) <= 5.5
    ).length;
    const qualityPct = Math.round((inSpecSamples / totalMotorSamples) * 100);

    const oeePct = Math.round((availabilityPct / 100) * (performancePct / 100) * (qualityPct / 100) * 100);

    // Cold room latest
    const coldLatest = coldDev
      ? await prisma.telemetryReading.findFirst({
          where: { deviceId: coldDev.id },
          orderBy: { recordedAt: "desc" },
        })
      : null;

    return {
      timeSeries,
      predictive: {
        bearingHealthPct,
        latestVib,
        latestTemp,
        zScoreVib,
        thermalSlope,
        isoZone,
        estimatedRulHours,
        predictiveSummary,
      },
      oee: {
        oeePct,
        availabilityPct,
        performancePct,
        qualityPct,
        criticalAlarms,
      },
      coldLatestTemp: coldLatest?.temperatureC ?? -18.4,
    };
  },

  async getEsgQcvnReport() {
    const [pmDev, gasDev, wwDev, coldDev] = await Promise.all([
      prisma.device.findUnique({ where: { deviceCode: "ENV-PM25" } }),
      prisma.device.findUnique({ where: { deviceCode: "ENV-GAS" } }),
      prisma.device.findUnique({ where: { deviceCode: "ENV-WW" } }),
      prisma.device.findUnique({ where: { deviceCode: "ENV-COLD" } }),
    ]);

    const [pmRows, gasRows, wwRows, coldRows] = await Promise.all([
      pmDev
        ? prisma.telemetryReading.findMany({
            where: { deviceId: pmDev.id },
            orderBy: { recordedAt: "desc" },
            take: 100,
          })
        : Promise.resolve([]),
      gasDev
        ? prisma.telemetryReading.findMany({
            where: { deviceId: gasDev.id },
            orderBy: { recordedAt: "desc" },
            take: 100,
          })
        : Promise.resolve([]),
      wwDev
        ? prisma.telemetryReading.findMany({
            where: { deviceId: wwDev.id },
            orderBy: { recordedAt: "desc" },
            take: 100,
          })
        : Promise.resolve([]),
      coldDev
        ? prisma.telemetryReading.findMany({
            where: { deviceId: coldDev.id },
            orderBy: { recordedAt: "desc" },
            take: 100,
          })
        : Promise.resolve([]),
    ]);

    const calcStats = (vals: number[]) => {
      if (vals.length === 0) return { min: 0, avg: 0, max: 0 };
      const min = Math.min(...vals);
      const max = Math.max(...vals);
      const avg = vals.reduce((s, v) => s + v, 0) / vals.length;
      return {
        min: Number(min.toFixed(2)),
        avg: Number(avg.toFixed(2)),
        max: Number(max.toFixed(2)),
      };
    };

    const pmVals = pmRows.map((r) => r.pm25UgM3 ?? 0).filter((v) => v > 0);
    const coVals = gasRows.map((r) => r.coPpm ?? 0).filter((v) => v > 0);
    const nh3Vals = gasRows.map((r) => r.nh3Ppm ?? 0).filter((v) => v > 0);
    const phVals = wwRows.map((r) => r.phLevel ?? 0).filter((v) => v > 0);
    const coldVals = coldRows.map((r) => r.temperatureC ?? -18);

    const pmStat = calcStats(pmVals);
    const coStat = calcStats(coVals);
    const nh3Stat = calcStats(nh3Vals);
    const phStat = calcStats(phVals);
    const coldStat = calcStats(coldVals);

    return [
      {
        parameter: "Bụi mịn PM2.5",
        standard: "QCVN 05:2023/BTNMT",
        limitLabel: `≤ ${QCVN_THRESHOLDS.pm25Max} µg/m³`,
        unit: "µg/m³",
        ...pmStat,
        compliant: pmStat.avg <= QCVN_THRESHOLDS.pm25Max,
      },
      {
        parameter: "Khí độc CO",
        standard: "QCVN 05:2023/BTNMT",
        limitLabel: `≤ ${QCVN_THRESHOLDS.coMax} ppm`,
        unit: "ppm",
        ...coStat,
        compliant: coStat.avg <= QCVN_THRESHOLDS.coMax,
      },
      {
        parameter: "Khí Amoniac (NH3)",
        standard: "QCVN 06:2009/BTNMT",
        limitLabel: `≤ ${QCVN_THRESHOLDS.nh3Max} ppm`,
        unit: "ppm",
        ...nh3Stat,
        compliant: nh3Stat.avg <= QCVN_THRESHOLDS.nh3Max,
      },
      {
        parameter: "Độ pH Nước thải Đầu ra",
        standard: "QCVN 40:2011/BTNMT (Cột A)",
        limitLabel: `${QCVN_THRESHOLDS.phMin} – ${QCVN_THRESHOLDS.phMax}`,
        unit: "pH",
        ...phStat,
        compliant: phStat.avg >= QCVN_THRESHOLDS.phMin && phStat.avg <= QCVN_THRESHOLDS.phMax,
      },
      {
        parameter: "Nhiệt độ Kho lạnh",
        standard: "TCVN Kho bảo quản",
        limitLabel: "-22°C đến -14°C",
        unit: "°C",
        ...coldStat,
        compliant: coldStat.avg <= -14,
      },
    ];
  },

  async generateAuditAndEsgCsv(): Promise<string> {
    const [logs, esg] = await Promise.all([
      prisma.controlAuditLog.findMany({ orderBy: { createdAt: "desc" }, take: 200 }),
      this.getEsgQcvnReport(),
    ]);

    const escapeCsv = (val: unknown) => `"${String(val ?? "").replace(/"/g, '""')}"`;

    const lines: string[] = [
      "=== BAO CAO TUAN THU MOI TRUONG QCVN (ESG) — NHA MAY THUC PHAM & DO UONG VSIP-02 (KCN VSIP BINH DUONG) ===",
      "Chi Tieu,Quy Chuan,Nguong Cho Phep,Min,Trung Binh,Max,Ket Luan",
      ...esg.map((e) =>
        [
          e.parameter,
          e.standard,
          e.limitLabel,
          e.min,
          e.avg,
          e.max,
          e.compliant ? "DAT CHUAN QCVN" : "VUOT NGUONG",
        ]
          .map(escapeCsv)
          .join(",")
      ),
      "",
      "=== NHAT KY DIEU KHIEN OT & KHOA LIEN DONG (CONTROL AUDIT LOG) ===",
      "Thoi Gian,Muc Do,Nguon,Nguoi Thuc Hien,Vai Tro,Hanh Dong,Thiet Bi,Trang Thai Moi,IP",
      ...logs.map((l) =>
        [
          l.createdAt.toISOString(),
          l.severity,
          l.source,
          l.actorEmail || "SYSTEM",
          l.actorRole || "SYSTEM",
          l.action,
          l.targetDeviceCode || "",
          l.newStateJson || "",
          l.ipAddress,
        ]
          .map(escapeCsv)
          .join(",")
      ),
    ];

    return "\uFEFF" + lines.join("\r\n");
  },
};
