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

    const snap = plantEngine.getSnapshot();
    const liveMotor = snap.devices.find((d) => d.deviceCode === "MTR-01");

    const vibValues = motorAsc.map((r) => r.vibrationMmS ?? 0).filter((v) => v > 0);
    const tempValues = motorAsc.map((r) => r.temperatureC ?? 0).filter((v) => v > 0);

    const latestVib = liveMotor?.metrics.vibrationMmS ?? vibValues[vibValues.length - 1] ?? 2.2;
    const latestTemp = liveMotor?.metrics.temperatureC ?? tempValues[tempValues.length - 1] ?? 62;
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

    // Rolling 8-hour shift OEE (Availability smoothly tracked 85-94%, never collapses to 0%)
    const availabilityPct = plantEngine.getShiftAvailabilityPct();

    const activeRpms = motorAsc.map((m) => m.rpm ?? 0).filter((r) => r > 100);
    const avgActiveRpm =
      activeRpms.length > 0
        ? activeRpms.reduce((s, v) => s + v, 0) / activeRpms.length
        : 1260;
    const performancePct = Math.max(65, Math.min(100, Math.round((avgActiveRpm / 1500) * 100)));

    const totalMotorSamples = Math.max(1, motorAsc.length);
    const inSpecSamples = motorAsc.filter(
      (m) => (m.temperatureC ?? 60) <= 85 && (m.vibrationMmS ?? 2) <= 5.5
    ).length;
    const qualityPct = Math.max(70, Math.round((inSpecSamples / totalMotorSamples) * 100));

    const oeePct = Math.round((availabilityPct / 100) * (performancePct / 100) * (qualityPct / 100) * 100);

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

  async getEmsOverview() {
    await plantEngine.ensureInitialized();
    const snap = plantEngine.getSnapshot();
    const rows = await prisma.energySnapshot.findMany({
      orderBy: { recordedAt: "desc" },
      take: 30,
    });

    const series = rows
      .slice()
      .reverse()
      .map((r) => ({
        time: new Date(r.recordedAt).toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        zoneAKw: r.zoneAKw,
        coldRoomKw: r.coldRoomKw,
        zoneBKw: r.zoneBKw,
        totalKw: r.totalKw,
        powerFactor: r.powerFactor,
      }));

    const zoneDistribution = [
      { name: "Phân khu A (Động cơ & Bơm)", kw: snap.energy.zoneAKw },
      { name: "Kho lạnh -18.6°C (Máy nén)", kw: snap.energy.coldRoomKw },
      { name: "Phân khu B (Nước thải & HSE)", kw: snap.energy.zoneBKw },
    ];

    return {
      live: snap.energy,
      series,
      zoneDistribution,
    };
  },

  async getRootCauseDiagnostics() {
    await plantEngine.ensureInitialized();
    const snap = plantEngine.getSnapshot();
    const motor = snap.devices.find((d) => d.deviceCode === "MTR-01");
    const pump = snap.devices.find((d) => d.deviceCode === "PMP-01");
    const valve = snap.devices.find((d) => d.deviceCode === "VLV-01");
    const gas = snap.devices.find((d) => d.deviceCode === "ENV-GAS");
    const cold = snap.devices.find((d) => d.deviceCode === "ENV-COLD");
    const ww = snap.devices.find((d) => d.deviceCode === "ENV-WW");

    const rootCauses: Array<{
      severity: "CRITICAL" | "WARNING" | "INFO";
      deviceCode: string;
      title: string;
      correlationEvidence: string;
      steps: string[];
      recommendedSpareParts: string;
    }> = [];

    const mTemp = motor?.metrics.temperatureC ?? 60;
    const mVib = motor?.metrics.vibrationMmS ?? 0;
    const mAmp = motor?.metrics.currentAmp ?? 0;
    const mRpm = motor?.metrics.rpm ?? 0;
    const vPct = valve?.controlState.valvePercent ?? 35;

    const lotoDevices = snap.devices.filter((d) => d.lotoLocked);
    if (lotoDevices.length > 0) {
      rootCauses.push({
        severity: "WARNING",
        deviceCode: lotoDevices.map((d) => d.deviceCode).join(", "),
        title: `Đang có ${lotoDevices.length} thiết bị được Khóa An toàn Bảo trì (LOTO)`,
        correlationEvidence: lotoDevices
          .map((d) => `${d.deviceCode}: ${d.lotoReason || "Đang bảo trì"} (Khóa bởi ${d.lotoLockedBy || "Kỹ sư"})`)
          .join(" | "),
        steps: [
          "Hoàn tất nghiệm thu cơ điện tại hiện trường trước khi gỡ thẻ LOTO.",
          "Lệnh điều khiển từ xa và dây chuyền MES đang bị khóa liên động bảo vệ kỹ thuật viên.",
        ],
        recommendedSpareParts: "Thẻ treo LOTO & Biên bản nghiệm thu bàn giao thiết bị",
      });
    }

    if (snap.eStopActive) {
      rootCauses.push({
        severity: "CRITICAL",
        deviceCode: "ZONE_A_ESTOP",
        title: "Toàn bộ Phân khu A đang bị Khóa Dừng Khẩn Cấp (E-STOP)",
        correlationEvidence: "Tín hiệu E-STOP kích hoạt từ HMI, cắt nguồn rơ-le MTR-01 & PMP-01, Van VLV-01 xả áp 100%.",
        steps: [
          "Kiểm tra hiện trường Bồn thanh trùng & trục động cơ không còn người thao tác nguy hiểm.",
          "Xác minh nguyên nhân dừng khẩn cấp trong Nhật ký OT.",
          "Bấm Reset E-STOP trên thanh Topbar để cấp phép khởi động lại.",
        ],
        recommendedSpareParts: "Không yêu cầu vật tư (Kiểm tra nút nhấn E-STOP tủ điện)",
      });
    }

    if (motor?.status === "INTERLOCK_TRIPPED" || mTemp >= 85 || mAmp >= 20) {
      rootCauses.push({
        severity: mTemp >= 90 || motor?.status === "INTERLOCK_TRIPPED" ? "CRITICAL" : "WARNING",
        deviceCode: "MTR-01",
        title: "Quá tải nhiệt & Dòng điện cao bất thường tại Động cơ Biến tần MTR-01",
        correlationEvidence: `Tương quan đa cảm biến: Nhiệt độ=${mTemp}°C, Dòng=${mAmp}A, Độ rung=${mVib}mm/s, Độ mở Van làm mát=${vPct}%.`,
        steps: [
          "Kiểm tra kẹt cơ khí tại khớp nối Bồn thanh trùng hoặc bạc đạn trục chính.",
          "Đảm bảo Van giải nhiệt VLV-01 thông suốt (100%), kiểm tra lưu lượng nước giải nhiệt.",
          "Lập Phiếu Bảo trì CMMS thay mỡ chịu nhiệt hoặc vòng bi SKF 6308 trước khi Reset.",
        ],
        recommendedSpareParts: "Vòng bi SKF 6308, Cảm biến nhiệt PT100, Phớt làm kín",
      });
    }

    if (mVib >= 4.5 && mRpm > 0) {
      rootCauses.push({
        severity: mVib >= 7.1 ? "CRITICAL" : "WARNING",
        deviceCode: "MTR-01",
        title: "Cảnh báo Sớm Mòn Vòng bi / Lệch đồng trục (ISO 10816)",
        correlationEvidence: `Biên độ rung đạt ${mVib} mm/s ở tốc độ ${mRpm} RPM (ngưỡng cảnh báo 4.5 mm/s).`,
        steps: [
          "Giảm tần số biến tần xuống dưới 35 Hz để hạn chế cộng hưởng cơ khí.",
          "Đo kiểm tra độ đồng tâm khớp nối bằng đồng hồ so trong ca bảo trì kế tiếp.",
        ],
        recommendedSpareParts: "Bộ vòng bi SKF 6308 + Cao su giảm chấn khớp nối",
      });
    }

    if ((gas?.metrics.coPpm ?? 0) > 30 || (gas?.metrics.nh3Ppm ?? 0) > 25) {
      rootCauses.push({
        severity: "CRITICAL",
        deviceCode: "ENV-GAS",
        title: "Rò rỉ Khí độc CO / NH3 vượt ngưỡng An toàn Kho lạnh & Xưởng",
        correlationEvidence: `ENV-GAS ghi nhận CO=${gas?.metrics.coPpm} ppm, NH3=${gas?.metrics.nh3Ppm} ppm (Vượt chuẩn QCVN).`,
        steps: [
          "Xác nhận Quạt hút khẩn cấp FAN-01 đang chạy 100% lưu lượng.",
          "Cô lập van đường ống tác nhân lạnh NH3 khu vực Kho lạnh VSIP-02.",
          "Sơ tán nhân sự khu vực B cho đến khi CO < 20 ppm.",
        ],
        recommendedSpareParts: "Gioăng mặt bích đường ống NH3, Cảm biến điện hóa CO/NH3",
      });
    }

    if (snap.energy.lowPowerFactorWarning) {
      rootCauses.push({
        severity: "WARNING",
        deviceCode: "EMS_METER",
        title: "Hệ số Công suất Cos φ suy giảm dưới 0.90 (Nguy cơ phạt công suất phản kháng EVN)",
        correlationEvidence: `Cos φ hiện tại = ${snap.energy.powerFactor}, Tổng tải = ${snap.energy.totalKw} kW.`,
        steps: [
          "Kiểm tra tủ tụ bù hạ thế phân xưởng A & chế độ chạy non tải của Biến tần.",
          "Tránh chạy động cơ ở tần số quá thấp kéo dài khi không có tải bơm.",
        ],
        recommendedSpareParts: "Contactor đóng cắt tụ bù & Tụ bù 25 kVAr",
      });
    }

    if (rootCauses.length === 0) {
      rootCauses.push({
        severity: "INFO",
        deviceCode: "VSIP-02",
        title: "Toàn bộ 8 thiết bị & cảm biến Nhà máy VSIP-02 vận hành tối ưu",
        correlationEvidence: `MTR-01: ${mTemp}°C / ${mRpm} RPM; PMP-01: ${pump?.metrics.pressureBar ?? 0} Bar; Kho lạnh: ${cold?.metrics.temperatureC ?? -18.4}°C; Nước thải pH=${ww?.metrics.phLevel ?? 7.1}; Cos φ=${snap.energy.powerFactor}.`,
        steps: [
          "Duy trì chế độ giám sát tự động và lưu vết chuỗi thời gian.",
          "Có thể khởi chạy Mẻ thanh trùng MES hoặc kiểm thử Liên động FAT/SAT khi cần thiết.",
        ],
        recommendedSpareParts: "Không có yêu cầu thay thế linh kiện",
      });
    }

    const hasCritical = rootCauses.some((c) => c.severity === "CRITICAL");
    const hasWarn = rootCauses.some((c) => c.severity === "WARNING");

    return {
      overallStatus: hasCritical ? "CRITICAL" : hasWarn ? "WARNING" : "OPTIMAL",
      confidencePct: hasCritical ? 96 : hasWarn ? 92 : 99,
      headline: hasCritical
        ? "Phát hiện Sự cố Cần Can Thiệp Khẩn Cấp"
        : hasWarn
        ? "Phát hiện Dấu hiệu Suy giảm Cần Bảo trì Sớm"
        : "Hệ thống Đạt Chuẩn An toàn & Hiệu suất Tối ưu",
      generatedAt: new Date().toISOString(),
      rootCauses,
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
        standard: "QCVN 05:2023/BTNMT & Tiêu chuẩn OSHA",
        limitLabel: `≤ ${QCVN_THRESHOLDS.pm25Max} µg/m³`,
        unit: "µg/m³",
        ...pmStat,
        compliant: pmStat.avg <= QCVN_THRESHOLDS.pm25Max,
      },
      {
        parameter: "Khí độc CO",
        standard: "QCVN 05:2023/BTNMT & Tiêu chuẩn OSHA",
        limitLabel: `≤ ${QCVN_THRESHOLDS.coMax} ppm`,
        unit: "ppm",
        ...coStat,
        compliant: coStat.avg <= QCVN_THRESHOLDS.coMax,
      },
      {
        parameter: "Khí Amoniac (NH3)",
        standard: "QCVN 05:2023/BTNMT & Tiêu chuẩn OSHA",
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
      "=== NHAT KY SU KIEN & THAO TAC (SOE LOG) ===",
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

  async getEnvironmentHistory(params: {
    range?: string;
    from?: string;
    to?: string;
    deviceCode?: string;
  }) {
    await plantEngine.ensureInitialized();

    const now = new Date();
    let fromDate: Date;
    let toDate: Date = now;

    if (params.range === "custom" && params.from) {
      const parsedFrom = new Date(params.from);
      const parsedTo = params.to ? new Date(params.to) : now;
      fromDate = Number.isNaN(parsedFrom.getTime())
        ? new Date(now.getTime() - 24 * 3600 * 1000)
        : parsedFrom;
      toDate = Number.isNaN(parsedTo.getTime()) ? now : parsedTo;
    } else {
      const rangeMsMap: Record<string, number> = {
        "15m": 15 * 60 * 1000,
        "1h": 60 * 60 * 1000,
        "6h": 6 * 3600 * 1000,
        "24h": 24 * 3600 * 1000,
        "7d": 7 * 24 * 3600 * 1000,
      };
      const deltaMs = rangeMsMap[params.range || "24h"] ?? 24 * 3600 * 1000;
      fromDate = new Date(now.getTime() - deltaMs);
    }

    const envCodes = ["ENV-PM25", "ENV-GAS", "ENV-COLD", "ENV-WW"];
    const targetCodes =
      params.deviceCode && params.deviceCode !== "ALL" && envCodes.includes(params.deviceCode)
        ? [params.deviceCode]
        : envCodes;

    const envDevices = await prisma.device.findMany({
      where: { deviceCode: { in: targetCodes } },
      select: { id: true, deviceCode: true, name: true },
    });

    const idToCode = new Map(envDevices.map((d) => [d.id, d.deviceCode]));
    const deviceIds = envDevices.map((d) => d.id);

    const rows =
      deviceIds.length > 0
        ? await prisma.telemetryReading.findMany({
            where: {
              deviceId: { in: deviceIds },
              recordedAt: { gte: fromDate, lte: toDate },
            },
            orderBy: { recordedAt: "asc" },
            take: 600,
          })
        : [];

    // Group readings by rounded 10s bucket so multi-sensor readings align cleanly on charts
    const bucketMap = new Map<
      string,
      {
        timestamp: string;
        time: string;
        pm25UgM3: number | null;
        coPpm: number | null;
        nh3Ppm: number | null;
        temperatureC: number | null;
        humidityPct: number | null;
        phLevel: number | null;
        wastewaterFlowLpm: number | null;
      }
    >();

    for (const r of rows) {
      const code = idToCode.get(r.deviceId) || "";
      const bucketSec = Math.floor(r.recordedAt.getTime() / 10_000) * 10_000;
      const key = String(bucketSec);
      const existing = bucketMap.get(key) ?? {
        timestamp: new Date(bucketSec).toISOString(),
        time: new Date(bucketSec).toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
        pm25UgM3: null,
        coPpm: null,
        nh3Ppm: null,
        temperatureC: null,
        humidityPct: null,
        phLevel: null,
        wastewaterFlowLpm: null,
      };
      if (code === "ENV-PM25" && r.pm25UgM3 !== null) existing.pm25UgM3 = r.pm25UgM3;
      if (code === "ENV-GAS") {
        if (r.coPpm !== null) existing.coPpm = r.coPpm;
        if (r.nh3Ppm !== null) existing.nh3Ppm = r.nh3Ppm;
      }
      if (code === "ENV-COLD") {
        if (r.temperatureC !== null) existing.temperatureC = r.temperatureC;
        if (r.humidityPct !== null) existing.humidityPct = r.humidityPct;
      }
      if (code === "ENV-WW") {
        if (r.phLevel !== null) existing.phLevel = r.phLevel;
        if (r.wastewaterFlowLpm !== null) existing.wastewaterFlowLpm = r.wastewaterFlowLpm;
      }
      bucketMap.set(key, existing);
    }

    const allBuckets = Array.from(bucketMap.values());
    const maxChartPoints = 80;
    const step = Math.max(1, Math.ceil(allBuckets.length / maxChartPoints));
    const chartSeries = allBuckets.filter((_, idx) => idx % step === 0 || idx === allBuckets.length - 1);

    const records = rows
      .slice(-120)
      .reverse()
      .map((r) => ({
        id: r.id,
        deviceCode: idToCode.get(r.deviceId) || "ENV",
        source: r.source,
        pm25UgM3: r.pm25UgM3,
        coPpm: r.coPpm,
        nh3Ppm: r.nh3Ppm,
        temperatureC: r.temperatureC,
        humidityPct: r.humidityPct,
        phLevel: r.phLevel,
        wastewaterFlowLpm: r.wastewaterFlowLpm,
        recordedAt: r.recordedAt.toISOString(),
      }));

    return {
      from: fromDate.toISOString(),
      to: toDate.toISOString(),
      totalMatched: rows.length,
      chartSeries,
      records,
    };
  },

  async generateEnvironmentCsv(params: {
    range?: string;
    from?: string;
    to?: string;
    deviceCode?: string;
  }): Promise<string> {
    const data = await this.getEnvironmentHistory(params);
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

    const lines: string[] = [
      "=== DU LIEU LICH SU QUAN TRAC MOI TRUONG — NEXUS SCADA VSIP-02 ===",
      `Khoang thoi gian,${data.from},${data.to}`,
      "Thoi Gian,Tram Cam Bien,Nguon,PM2.5 (ug/m3),CO (ppm),NH3 (ppm),Nhiet Do (C),Do Am (%),pH,Luu Luong Xa (L/phut)",
      ...data.records.map((r) =>
        [
          r.recordedAt,
          r.deviceCode,
          r.source,
          r.pm25UgM3 ?? "",
          r.coPpm ?? "",
          r.nh3Ppm ?? "",
          r.temperatureC ?? "",
          r.humidityPct ?? "",
          r.phLevel ?? "",
          r.wastewaterFlowLpm ?? "",
        ]
          .map(esc)
          .join(",")
      ),
    ];
    return "\uFEFF" + lines.join("\r\n");
  },
};
