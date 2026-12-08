import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  computeAuditHash,
  computeBlockHash,
  computeEnvLedgerHash,
  computeMerkleRoot,
  computeValidatorSignature,
  sha256Hex,
} from "../src/lib/crypto-hash";

const prisma = new PrismaClient();

async function main() {
  console.log("⚙️ Đang khởi tạo dữ liệu vận hành NEXUS AIoT & BLOCKCHAIN SCADA V6.0 (VSIP-02)...");

  await prisma.visionEvent.deleteMany();
  await prisma.blockchainBlock.deleteMany();
  await prisma.environmentalLedger.deleteMany();
  await prisma.sparePart.deleteMany();
  await prisma.shiftHandover.deleteMany();
  await prisma.energySnapshot.deleteMany();
  await prisma.workOrder.deleteMany();
  await prisma.batchOrder.deleteMany();
  await prisma.controlAuditLog.deleteMany();
  await prisma.alarmEvent.deleteMany();
  await prisma.telemetryReading.deleteMany();
  await prisma.automationRule.deleteMany();
  await prisma.device.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = await bcrypt.hash("Nexus@2026!", 10);

  // 1. 3 Tài khoản RBAC chuẩn Công nghiệp OT/IT
  const director = await prisma.user.create({
    data: {
      email: "director@nexus-iiot.vn",
      passwordHash,
      fullName: "TS. Trần Quốc Việt",
      role: "PLANT_DIRECTOR",
      department: "Ban Giám đốc — VSIP-02",
      badgeCode: "DIR-001",
    },
  });

  const engineer = await prisma.user.create({
    data: {
      email: "engineer@nexus-iiot.vn",
      passwordHash,
      fullName: "KS. Lê Minh Đức",
      role: "CONTROL_ENGINEER",
      department: "Phòng SCADA & Tự động hóa — VSIP-02",
      badgeCode: "ENG-104",
    },
  });

  await prisma.user.create({
    data: {
      email: "auditor@nexus-iiot.vn",
      passwordHash,
      fullName: "ThS. Đặng Hoàng Long",
      role: "SAFETY_AUDITOR",
      department: "Thanh tra An toàn & Môi trường — VSIP-02",
      badgeCode: "AUD-305",
    },
  });

  await prisma.user.create({
    data: {
      email: "viewer@nexus-iiot.vn",
      passwordHash,
      fullName: "Nguyễn Thị Lan Anh",
      role: "VIEWER",
      department: "Phòng HSE Môi trường — VSIP-02",
      badgeCode: "HSE-209",
    },
  });

  // 2. 8 Thiết bị & Cảm biến Công nghiệp Nhà máy Thực phẩm & Đồ uống VSIP-02
  const deviceSpecs = [
    {
      deviceCode: "MTR-01",
      name: "Động cơ Chính & Biến tần Trục A",
      zone: "ZONE_A",
      deviceType: "MOTOR_VFD",
      protocol: "MODBUS_TCP",
      status: "RUNNING",
      deviceToken: "nxs_esp32_mtr01_2026",
      controlState: { powerOn: true, frequencyHz: 42 },
      metrics: { temperatureC: 62.4, vibrationMmS: 2.25, rpm: 1260, currentAmp: 13.4 },
    },
    {
      deviceCode: "PMP-01",
      name: "Hệ thống Bơm Cao áp & Bồn Áp suất Thanh trùng",
      zone: "ZONE_A",
      deviceType: "PUMP_TANK",
      protocol: "MODBUS_TCP",
      status: "RUNNING",
      deviceToken: "nxs_esp32_pmp01_2026",
      controlState: { powerOn: true },
      metrics: { pressureBar: 4.85, flowRateLpm: 142.0, tankLevelPct: 66.5 },
    },
    {
      deviceCode: "VLV-01",
      name: "Van Xả & Làm mát Điện từ",
      zone: "ZONE_A",
      deviceType: "SOLENOID_VALVE",
      protocol: "OPC_UA",
      status: "RUNNING",
      deviceToken: "nxs_esp32_vlv01_2026",
      controlState: { valvePercent: 35 },
      metrics: { valveOpenPct: 35 },
    },
    {
      deviceCode: "FAN-01",
      name: "Quạt Hút Khẩn cấp Phân xưởng",
      zone: "ZONE_A",
      deviceType: "EXHAUST_FAN",
      protocol: "MQTT_ESP32",
      status: "STOPPED",
      deviceToken: "nxs_esp32_fan01_2026",
      controlState: { powerOn: false, fanSpeed: 0 },
      metrics: { rpm: 0 },
    },
    {
      deviceCode: "ENV-PM25",
      name: "Cảm biến Bụi mịn PM2.5 Nhà xưởng",
      zone: "ZONE_B",
      deviceType: "PM25_SENSOR",
      protocol: "MQTT_ESP32",
      status: "RUNNING",
      deviceToken: "nxs_esp32_pm25_2026",
      controlState: {},
      metrics: { pm25UgM3: 24.8 },
    },
    {
      deviceCode: "ENV-GAS",
      name: "Cảm biến Khí độc CO / NH3",
      zone: "ZONE_B",
      deviceType: "GAS_SENSOR",
      protocol: "MQTT_ESP32",
      status: "RUNNING",
      deviceToken: "nxs_esp32_env_gas_2026",
      controlState: {},
      metrics: { coPpm: 8.2, nh3Ppm: 4.1 },
    },
    {
      deviceCode: "ENV-COLD",
      name: "Cảm biến Nhiệt - Ẩm Kho lạnh",
      zone: "ZONE_B",
      deviceType: "COLD_ROOM",
      protocol: "MQTT_ESP32",
      status: "RUNNING",
      deviceToken: "nxs_esp32_cold_2026",
      controlState: {},
      metrics: { temperatureC: -18.6, humidityPct: 61.5 },
    },
    {
      deviceCode: "ENV-WW",
      name: "Trạm Quan trắc Nước thải Đầu ra",
      zone: "ZONE_B",
      deviceType: "WASTEWATER",
      protocol: "MODBUS_TCP",
      status: "RUNNING",
      deviceToken: "nxs_esp32_ww_2026",
      controlState: {},
      metrics: { phLevel: 7.12, wastewaterFlowLpm: 54.0 },
    },
  ];

  const createdDevices: Record<string, { id: string; zone: string }> = {};
  for (const spec of deviceSpecs) {
    const dev = await prisma.device.create({
      data: {
        deviceCode: spec.deviceCode,
        name: spec.name,
        zone: spec.zone,
        deviceType: spec.deviceType,
        protocol: spec.protocol,
        status: spec.status,
        isOnline: true,
        isHardwareLive: false,
        deviceToken: spec.deviceToken,
        controlStateJson: JSON.stringify(spec.controlState),
        lastMetricsJson: JSON.stringify(spec.metrics),
      },
    });
    createdDevices[spec.deviceCode] = { id: dev.id, zone: dev.zone };
  }

  // 3. 4 Luật Tự động hóa & Khóa Liên động
  await prisma.automationRule.createMany({
    data: [
      {
        name: "Mở Van Làm mát khi Động cơ nóng",
        description: "Tự động mở Van VLV-01 100% khi nhiệt độ động cơ vượt ngưỡng 85°C.",
        enabled: true,
        sourceDeviceCode: "MTR-01",
        metricKey: "temperatureC",
        operator: ">",
        threshold: 85,
        targetDeviceCode: "VLV-01",
        targetAction: "OPEN_VALVE_100",
        severity: "WARNING",
        cooldownSec: 10,
        triggerCount: 2,
        createdById: engineer.id,
      },
      {
        name: "Khóa Liên động Chống Cháy Động cơ",
        description: "Ngắt rơ-le động cơ MTR-01 khẩn cấp khi nhiệt độ vượt ngưỡng nguy hiểm 95°C.",
        enabled: true,
        sourceDeviceCode: "MTR-01",
        metricKey: "temperatureC",
        operator: ">",
        threshold: 95,
        targetDeviceCode: "MTR-01",
        targetAction: "STOP_MOTOR",
        severity: "CRITICAL",
        cooldownSec: 10,
        triggerCount: 1,
        createdById: director.id,
      },
      {
        name: "Kích hoạt Quạt Hút Rò rỉ Khí độc CO",
        description: "Tự động bật Quạt hút FAN-01 công suất 100% khi nồng độ CO vượt 35 ppm.",
        enabled: true,
        sourceDeviceCode: "ENV-GAS",
        metricKey: "coPpm",
        operator: ">",
        threshold: 35,
        targetDeviceCode: "FAN-01",
        targetAction: "START_EXHAUST_FAN",
        severity: "CRITICAL",
        cooldownSec: 10,
        triggerCount: 1,
        createdById: engineer.id,
      },
      {
        name: "Cảnh báo Sớm Mòn Vòng bi (ISO 10816)",
        description: "Cảnh báo Bảo trì dự đoán khi độ rung trục chính vượt 6.5 mm/s.",
        enabled: true,
        sourceDeviceCode: "MTR-01",
        metricKey: "vibrationMmS",
        operator: ">",
        threshold: 6.5,
        targetDeviceCode: "MTR-01",
        targetAction: "TRIGGER_ALARM_ONLY",
        severity: "WARNING",
        cooldownSec: 15,
        triggerCount: 3,
        createdById: engineer.id,
      },
    ],
  });

  // 4. Lịch sử Chuỗi Thời Gian (TelemetryReading)
  const now = Date.now();
  const readingsBatch = [];

  for (let i = 35; i >= 0; i--) {
    const ts = new Date(now - i * 30_000);
    const wave = Math.sin(i * 0.35);

    readingsBatch.push(
      {
        deviceId: createdDevices["MTR-01"].id,
        zone: "ZONE_A",
        source: "SIMULATOR",
        temperatureC: Number((61.5 + wave * 2.4).toFixed(1)),
        vibrationMmS: Number((2.15 + Math.abs(wave) * 0.45).toFixed(2)),
        rpm: Math.round(1255 + wave * 18),
        currentAmp: Number((13.2 + wave * 0.6).toFixed(1)),
        recordedAt: ts,
      },
      {
        deviceId: createdDevices["PMP-01"].id,
        zone: "ZONE_A",
        source: "SIMULATOR",
        pressureBar: Number((4.8 + wave * 0.25).toFixed(2)),
        flowRateLpm: Number((141 + wave * 5.2).toFixed(1)),
        tankLevelPct: Number((66 + wave * 2.1).toFixed(1)),
        recordedAt: ts,
      },
      {
        deviceId: createdDevices["ENV-PM25"].id,
        zone: "ZONE_B",
        source: "SIMULATOR",
        pm25UgM3: Number((24.2 + wave * 3.1).toFixed(1)),
        recordedAt: ts,
      },
      {
        deviceId: createdDevices["ENV-GAS"].id,
        zone: "ZONE_B",
        source: "SIMULATOR",
        coPpm: Number((8.1 + Math.abs(wave) * 1.4).toFixed(1)),
        nh3Ppm: Number((4.0 + Math.abs(wave) * 0.6).toFixed(1)),
        recordedAt: ts,
      },
      {
        deviceId: createdDevices["ENV-COLD"].id,
        zone: "ZONE_B",
        source: "SIMULATOR",
        temperatureC: Number((-18.6 + wave * 0.35).toFixed(1)),
        humidityPct: Number((61.2 + wave * 1.5).toFixed(1)),
        recordedAt: ts,
      },
      {
        deviceId: createdDevices["ENV-WW"].id,
        zone: "ZONE_B",
        source: "SIMULATOR",
        phLevel: Number((7.12 + wave * 0.14).toFixed(2)),
        wastewaterFlowLpm: Number((53 + wave * 3.8).toFixed(1)),
        recordedAt: ts,
      }
    );
  }

  await prisma.telemetryReading.createMany({ data: readingsBatch });

  // 5. Lịch sử Cảnh báo ISA-18.2 & Nhật ký Sự kiện SOE
  await prisma.alarmEvent.createMany({
    data: [
      {
        deviceId: createdDevices["MTR-01"].id,
        deviceCode: "MTR-01",
        zone: "ZONE_A",
        severity: "WARNING",
        priorityLevel: "HIGH",
        title: "Kiểm tra định kỳ độ rung vòng bi",
        message: "Độ rung trục chính đạt 4.7 mm/s trong ca trước khi bôi trơn.",
        metricKey: "vibrationMmS",
        metricValue: 4.7,
        threshold: 4.5,
        autoActionTaken: "Cảnh báo kỹ sư bảo trì",
        status: "ACK",
        acknowledgedBy: `${engineer.fullName} (${engineer.email})`,
        ackNote: "Đã kiểm tra rung động khớp nối, lên lịch bơm mỡ chịu nhiệt ca bảo trì.",
        acknowledgedAt: new Date(now - 1800_000),
      },
      {
        deviceId: createdDevices["ENV-WW"].id,
        deviceCode: "ENV-WW",
        zone: "ZONE_B",
        severity: "INFO",
        priorityLevel: "LOW",
        title: "Hiệu chuẩn đầu dò pH Trạm nước thải",
        message: "Đã hoàn tất hiệu chuẩn dung dịch chuẩn pH 7.00 đạt chuẩn QCVN 40:2011/BTNMT (Cột A).",
        status: "CLEARED",
        acknowledgedBy: `${director.fullName} (${director.email})`,
        ackNote: "Nghiệm thu đạt chuẩn đầu dò pH online.",
        acknowledgedAt: new Date(now - 7200_000),
        resolvedAt: new Date(now - 7000_000),
      },
    ],
  });

  // 5b. Chuỗi Nhật ký Sự kiện SOE niêm phong SHA-256 liên kết
  const seedAuditEntries = [
    {
      actorId: director.id,
      actorEmail: director.email,
      actorRole: director.role,
      action: "AUTH_LOGIN_SUCCESS",
      targetDeviceCode: "",
      previousStateJson: null,
      newStateJson: "",
      source: "OPERATOR_HMI",
      ipAddress: "10.10.2.15",
      severity: "INFO",
      offsetMs: 300_000,
    },
    {
      actorId: engineer.id,
      actorEmail: engineer.email,
      actorRole: engineer.role,
      action: "SET_MTR-01",
      targetDeviceCode: "MTR-01",
      previousStateJson: JSON.stringify({ powerOn: true, frequencyHz: 38 }),
      newStateJson: JSON.stringify({ powerOn: true, frequencyHz: 42 }),
      source: "OPERATOR_HMI",
      ipAddress: "10.10.2.28",
      severity: "INFO",
      offsetMs: 240_000,
    },
    {
      actorId: engineer.id,
      actorEmail: engineer.email,
      actorRole: engineer.role,
      action: "SET_VLV-01",
      targetDeviceCode: "VLV-01",
      previousStateJson: JSON.stringify({ valvePercent: 25 }),
      newStateJson: JSON.stringify({ valvePercent: 35 }),
      source: "OPERATOR_HMI",
      ipAddress: "10.10.2.28",
      severity: "INFO",
      offsetMs: 180_000,
    },
    {
      actorId: director.id,
      actorEmail: director.email,
      actorRole: director.role,
      action: "PID_CONFIG_READY",
      targetDeviceCode: "MTR-01/VLV-01",
      previousStateJson: null,
      newStateJson: JSON.stringify({ setpointTempC: 60, kp: 2.8, ki: 0.35, kd: 0.9 }),
      source: "OPERATOR_HMI",
      ipAddress: "10.10.2.15",
      severity: "INFO",
      offsetMs: 120_000,
    },
    {
      actorId: null,
      actorEmail: "SHA256_GENESIS_ANCHOR",
      actorRole: "SYSTEM",
      action: "COMPLIANCE_LEDGER_INITIALIZED",
      targetDeviceCode: "ENV-VSIP02",
      previousStateJson: null,
      newStateJson: JSON.stringify({ standard: "QCVN 40:2011/BTNMT Cột A" }),
      source: "SYSTEM",
      ipAddress: "127.0.0.1",
      severity: "INFO",
      offsetMs: 60_000,
    },
  ];

  let auditPrevHash = "GENESIS";
  for (const item of seedAuditEntries) {
    const tsDate = new Date(now - item.offsetMs);
    const hashTimestamp = tsDate.toISOString();
    const currentHash = computeAuditHash(
      auditPrevHash,
      {
        action: item.action,
        actorEmail: item.actorEmail,
        targetDeviceCode: item.targetDeviceCode,
        newStateJson: item.newStateJson,
        source: item.source,
        severity: item.severity,
      },
      hashTimestamp
    );
    await prisma.controlAuditLog.create({
      data: {
        actorId: item.actorId,
        actorEmail: item.actorEmail,
        actorRole: item.actorRole,
        action: item.action,
        targetDeviceCode: item.targetDeviceCode || null,
        previousStateJson: item.previousStateJson,
        newStateJson: item.newStateJson || null,
        source: item.source,
        ipAddress: item.ipAddress,
        severity: item.severity,
        prevHash: auditPrevHash,
        currentHash,
        hashTimestamp,
        createdAt: tsDate,
      },
    });
    auditPrevHash = currentHash;
  }

  // 5c. Sổ cái Niêm phong SHA-256 Quan trắc Xả thải QCVN 40:2011/BTNMT
  let envPrevHash = "GENESIS";
  for (let i = 7; i >= 0; i--) {
    const tsDate = new Date(now - i * 180_000);
    const sealedAtIso = tsDate.toISOString();
    const wave = Math.sin(i * 0.45);
    const payload = {
      stationCode: "ENV-VSIP02",
      phLevel: Number((7.12 + wave * 0.12).toFixed(2)),
      wastewaterFlowLpm: Number((52.5 + wave * 3.4).toFixed(1)),
      pm25UgM3: Number((24.6 + wave * 2.1).toFixed(1)),
      coPpm: Number((8.1 + Math.abs(wave) * 0.9).toFixed(1)),
      nh3Ppm: Number((4.0 + Math.abs(wave) * 0.4).toFixed(1)),
      qcvnCompliant: true,
    };
    const currentHash = computeEnvLedgerHash(envPrevHash, payload, sealedAtIso);
    await prisma.environmentalLedger.create({
      data: {
        ...payload,
        prevHash: envPrevHash,
        currentHash,
        sealedAtIso,
        createdAt: tsDate,
      },
    });
    envPrevHash = currentHash;
  }

  // 6. V3.0 MES Batch Orders & HACCP Batch Genealogy
  const todayStamp = (() => {
    const d = new Date(now);
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  })();

  await prisma.batchOrder.createMany({
    data: [
      {
        batchCode: "VSIP-2026-001",
        lotNumber: `LOT-VSIP02-${todayStamp}-01`,
        recipeKey: "MILK_PASTEURIZATION_75C",
        recipeName: "Thanh trùng Sữa tươi 75°C",
        targetTempC: 75,
        targetPressureBar: 4.8,
        volumeLiters: 2500,
        peakTempC: 75.8,
        holdDurationSec: 320,
        haccpStatus: "PASS",
        haccpNote: "Đạt chuẩn CCP HACCP (Nhiệt đỉnh 75.8°C ≥ 73.5°C, giữ nhiệt 320s).",
        currentStageIndex: 3,
        currentStageName: "Hoàn tất Mẻ Sản Xuất",
        progressPct: 100,
        status: "COMPLETED",
        startedByEmail: engineer.email,
        startedAt: new Date(now - 4 * 3600_000),
        completedAt: new Date(now - 3.5 * 3600_000),
      },
      {
        batchCode: "VSIP-2026-002",
        lotNumber: `LOT-VSIP02-${todayStamp}-02`,
        recipeKey: "JUICE_UHT_121C",
        recipeName: "Tiệt trùng UHT Nước trái cây 121°C",
        targetTempC: 121,
        targetPressureBar: 6.2,
        volumeLiters: 3000,
        peakTempC: 121.6,
        holdDurationSec: 240,
        haccpStatus: "PASS",
        haccpNote: "Đạt chuẩn CCP HACCP UHT (Nhiệt đỉnh 121.6°C ≥ 119.5°C, giữ nhiệt 240s).",
        currentStageIndex: 3,
        currentStageName: "Hoàn tất Mẻ Sản Xuất",
        progressPct: 100,
        status: "COMPLETED",
        startedByEmail: engineer.email,
        startedAt: new Date(now - 2.5 * 3600_000),
        completedAt: new Date(now - 2.0 * 3600_000),
      },
      {
        batchCode: "VSIP-2026-003",
        lotNumber: `LOT-VSIP02-${todayStamp}-03`,
        recipeKey: "AUTO_CIP_CLEANING",
        recipeName: "Quy trình Rửa đường ống CIP tự động",
        targetTempC: 68,
        targetPressureBar: 5.1,
        volumeLiters: 1800,
        peakTempC: 68.5,
        holdDurationSec: 420,
        haccpStatus: "PASS",
        haccpNote: "Đạt chuẩn vệ sinh CIP đường ống thực phẩm trước khi đóng lô.",
        currentStageIndex: 3,
        currentStageName: "Hoàn tất Mẻ Sản Xuất",
        progressPct: 100,
        status: "COMPLETED",
        startedByEmail: director.email,
        startedAt: new Date(now - 1.2 * 3600_000),
        completedAt: new Date(now - 0.9 * 3600_000),
      },
    ],
  });

  // 7. V4.0 Kho Phụ Tùng Bảo Trì (CMMS Spare Parts Inventory) & Phiếu Công tác Bảo trì
  await prisma.sparePart.createMany({
    data: [
      {
        sku: "SKF-6308-2RS",
        name: "Vòng bi cầu chịu tải cao SKF 6308-2RS",
        category: "Cơ khí truyền động",
        compatibleDevice: "MTR-01",
        stockQty: 2,
        minStock: 4,
        unit: "Bộ",
        unitCostVnd: 1450000,
        location: "Kệ A1-03 • Kho Cơ điện VSIP-02",
      },
      {
        sku: "SEAL-MG12-35",
        name: "Phốt cơ khí bơm thực phẩm Burgmann MG12-35",
        category: "Bơm & Thủy lực",
        compatibleDevice: "PMP-01",
        stockQty: 5,
        minStock: 3,
        unit: "Bộ",
        unitCostVnd: 2350000,
        location: "Kệ A2-01 • Kho Cơ điện VSIP-02",
      },
      {
        sku: "SENS-PT100-A",
        name: "Cảm biến nhiệt độ PT100 Class A (Inox 316L)",
        category: "Đo lường & Cảm biến",
        compatibleDevice: "MTR-01",
        stockQty: 6,
        minStock: 3,
        unit: "Cái",
        unitCostVnd: 890000,
        location: "Tủ B1-02 • Phòng Thiết bị Tự động",
      },
      {
        sku: "RLY-TH-25A",
        name: "Rơ-le nhiệt bảo vệ quá tải Schneider LRD22 (16-24A)",
        category: "Tủ điện & Đóng cắt",
        compatibleDevice: "MTR-01",
        stockQty: 1,
        minStock: 3,
        unit: "Cái",
        unitCostVnd: 720000,
        location: "Tủ B2-05 • Phòng Thiết bị Tự động",
      },
      {
        sku: "VFD-ABB-15KW",
        name: "Biến tần công nghiệp ABB ACS580 15kW (Dự phòng)",
        category: "Biến tần & Điều khiển",
        compatibleDevice: "MTR-01",
        stockQty: 2,
        minStock: 1,
        unit: "Bộ",
        unitCostVnd: 18500000,
        location: "Kho VIP-01 • Phòng Kỹ thuật Điện",
      },
      {
        sku: "FLTR-NH3-AC",
        name: "Bộ lọc than hoạt tính & đầu dò khí CO/NH3",
        category: "An toàn HSE",
        compatibleDevice: "ENV-GAS",
        stockQty: 8,
        minStock: 4,
        unit: "Bộ",
        unitCostVnd: 1120000,
        location: "Kệ C1-04 • Kho An toàn HSE",
      },
    ],
  });

  await prisma.workOrder.createMany({
    data: [
      {
        ticketCode: "WO-260101",
        deviceCode: "MTR-01",
        title: "Kiểm tra bôi trơn & thay Vòng bi SKF 6308",
        rootCause: "Độ rung dự đoán đạt ngưỡng theo dõi 4.2 mm/s ở tải cao 48Hz.",
        spareParts: "Vòng bi cầu chịu tải cao SKF 6308-2RS (SKF-6308-2RS × 1 Bộ)",
        sparePartSku: "SKF-6308-2RS",
        sparePartQty: 1,
        materialCostVnd: 0,
        priority: "HIGH",
        status: "PENDING",
        assigneeName: "KTV. Phạm Minh Tuấn",
        createdByEmail: engineer.email,
        source: "PREDICTIVE_AI",
      },
      {
        ticketCode: "WO-260102",
        deviceCode: "PMP-01",
        title: "Bảo dưỡng phớt cơ khí Bơm Cao áp Thanh trùng",
        rootCause: "Kiểm tra định kỳ sau 500 giờ vận hành bồn áp suất.",
        spareParts: "Phốt cơ khí bơm thực phẩm Burgmann MG12-35 (SEAL-MG12-35 × 1 Bộ)",
        sparePartSku: "SEAL-MG12-35",
        sparePartQty: 1,
        materialCostVnd: 0,
        priority: "MEDIUM",
        status: "IN_PROGRESS",
        assigneeName: "KTV. Nguyễn Văn Hải",
        createdByEmail: engineer.email,
        source: "MANUAL",
      },
      {
        ticketCode: "WO-260103",
        deviceCode: "ENV-COLD",
        title: "Vệ sinh dàn ngưng Kho lạnh -18.6°C & kiểm tra đầu dò NH3",
        rootCause: "Tối ưu hệ số Cos φ và công suất máy nén kho lạnh.",
        spareParts: "Bộ lọc than hoạt tính & đầu dò khí CO/NH3 (FLTR-NH3-AC × 1 Bộ)",
        sparePartSku: "FLTR-NH3-AC",
        sparePartQty: 1,
        materialCostVnd: 1120000,
        priority: "LOW",
        status: "COMPLETED",
        assigneeName: "KTV. Trần Thanh Bình",
        createdByEmail: director.email,
        source: "MANUAL",
        completedAt: new Date(now - 5 * 3600_000),
      },
      {
        ticketCode: "WO-260104",
        deviceCode: "MTR-01",
        title: "Thay cảm biến nhiệt PT100 trục chính & hiệu chuẩn PID",
        rootCause: "Kiểm tra đáp ứng khóa liên động < 500ms đầu ca sáng.",
        spareParts: "Cảm biến nhiệt độ PT100 Class A (SENS-PT100-A × 1 Cái)",
        sparePartSku: "SENS-PT100-A",
        sparePartQty: 1,
        materialCostVnd: 890000,
        priority: "MEDIUM",
        status: "COMPLETED",
        assigneeName: "KTV. Phạm Minh Tuấn",
        createdByEmail: engineer.email,
        source: "MANUAL",
        completedAt: new Date(now - 8 * 3600_000),
      },
    ],
  });

  // 8. V2.0 EMS Energy & Carbon History (24 điểm dữ liệu trong ca 8h)
  const energyBatch = [];
  let cumKwh = 382.0;
  for (let i = 23; i >= 0; i--) {
    const wave = Math.sin(i * 0.4);
    const zoneAKw = Number((15.8 + wave * 2.1).toFixed(2));
    const coldRoomKw = Number((18.5 + wave * 0.6).toFixed(2));
    const zoneBKw = Number((5.1 + Math.abs(wave) * 0.5).toFixed(2));
    const totalKw = Number((zoneAKw + coldRoomKw + zoneBKw).toFixed(2));
    cumKwh = Number((cumKwh + totalKw * 0.04).toFixed(2));
    const pf = Number((0.93 + wave * 0.02).toFixed(2));
    energyBatch.push({
      zoneAKw,
      zoneBKw,
      coldRoomKw,
      totalKw,
      cumulativeKwh: cumKwh,
      powerFactor: pf,
      tariffType: "NORMAL",
      estimatedCostVnd: Math.round(cumKwh * 1833),
      co2EmissionsKg: Number((cumKwh * 0.6766).toFixed(2)),
      recordedAt: new Date(now - i * 180_000),
    });
  }
  await prisma.energySnapshot.createMany({ data: energyBatch });

  // 9. V3.0 Shift Handover Logs (Bàn giao Ca trực Điện tử)
  await prisma.shiftHandover.createMany({
    data: [
      {
        shiftCode: "SHIFT_3",
        shiftName: "Ca 3 (22:00 - 06:00)",
        supervisorEmail: engineer.email,
        supervisorName: engineer.fullName,
        nextEngineerName: "KS. Nguyễn Hoàng Nam",
        totalKwh: 382.4,
        batchesCompleted: 1,
        activeAlarmsCount: 0,
        lotoDevicesCount: 0,
        handoverNotes: "Dây chuyền Thanh trùng & Kho lạnh -18.6°C vận hành ổn định. Đã vệ sinh CIP đường ống lúc 04:30.",
        safetyChecklist: JSON.stringify([
          "Kiểm tra áp suất bồn thanh trùng & van an toàn",
          "Xác nhận không có thiết bị khóa LOTO tồn đọng",
          "Kiểm tra hệ số công suất Cos φ > 0.90",
        ]),
        signedAt: new Date(now - 14 * 3600_000),
      },
      {
        shiftCode: "SHIFT_1",
        shiftName: "Ca 1 (06:00 - 14:00)",
        supervisorEmail: director.email,
        supervisorName: director.fullName,
        nextEngineerName: engineer.fullName,
        totalKwh: 418.4,
        batchesCompleted: 3,
        activeAlarmsCount: 1,
        lotoDevicesCount: 0,
        handoverNotes: "Hoàn tất 3 lô thanh trùng & UHT đạt chuẩn HACCP PASS. Lưu ý theo dõi độ rung vòng bi MTR-01 ở tải cao 48Hz.",
        safetyChecklist: JSON.stringify([
          "Kiểm tra áp suất bồn thanh trùng & van an toàn",
          "Xác nhận không có thiết bị khóa LOTO tồn đọng",
          "Bàn giao phiếu CMMS WO-260101 cho ca kế tiếp",
        ]),
        signedAt: new Date(now - 6 * 3600_000),
      },
    ],
  });

  // 10. V6.0 Nexus Industrial Blockchain (Genesis + 3 HACCP Batch Blocks + 1 QCVN Env Block)
  const seededBatches = await prisma.batchOrder.findMany({ orderBy: { startedAt: "asc" } });
  const blockDefs: Array<{
    blockType: "GENESIS" | "HACCP_BATCH" | "QCVN_ENV";
    refId: string;
    refCode: string;
    payload: Record<string, unknown>;
    carbonKgPerBatch: number;
    offsetMs: number;
  }> = [
    {
      blockType: "GENESIS",
      refId: "GENESIS-VSIP02",
      refCode: "VSIP02-GENESIS",
      payload: {
        network: "NEXUS Industrial Consortium Chain (VSIP-02)",
        consensus: "PoA Validator Smart Contract",
        site: "Nhà máy Thực phẩm & Đồ uống VSIP-02",
      },
      carbonKgPerBatch: 0,
      offsetMs: 6 * 3600_000,
    },
    ...seededBatches.map((b, idx) => ({
      blockType: "HACCP_BATCH" as const,
      refId: b.id,
      refCode: b.lotNumber || b.batchCode,
      payload: {
        batchCode: b.batchCode,
        lotNumber: b.lotNumber,
        recipeName: b.recipeName,
        volumeLiters: b.volumeLiters,
        peakTempC: b.peakTempC,
        holdDurationSec: b.holdDurationSec,
        haccpStatus: b.haccpStatus,
      },
      carbonKgPerBatch: Number((b.volumeLiters * 0.0178).toFixed(2)),
      offsetMs: (4 - idx) * 3600_000,
    })),
    {
      blockType: "QCVN_ENV",
      refId: "ENV-VSIP02-ANCHOR",
      refCode: "QCVN40-VSIP02",
      payload: {
        station: "Trạm Quan trắc Nước thải & HSE VSIP-02",
        standard: "QCVN 40:2011/BTNMT (Cột A)",
        phLevel: 7.12,
        wastewaterFlowLpm: 54.0,
        pm25UgM3: 24.8,
        coPpm: 8.2,
        nh3Ppm: 4.1,
        qcvnCompliant: true,
      },
      carbonKgPerBatch: 283.09,
      offsetMs: 30 * 60_000,
    },
  ];

  let bPrevHash = "0".repeat(64);
  for (let i = 0; i < blockDefs.length; i++) {
    const def = blockDefs[i];
    const tsDate = new Date(now - def.offsetMs);
    const minedAtIso = tsDate.toISOString();
    const payloadJson = JSON.stringify(def.payload);
    const txHash = sha256Hex(`${i}|${def.blockType}|${def.refCode}|${payloadJson}|${minedAtIso}`);
    const merkleRoot = computeMerkleRoot([txHash, payloadJson, def.refCode]);
    const blockHash = computeBlockHash({
      blockNumber: i,
      blockType: def.blockType,
      refCode: def.refCode,
      prevHash: bPrevHash,
      merkleRoot,
      txHash,
      payloadJson,
      minedAtIso,
    });
    const validatorSignature = computeValidatorSignature(blockHash);

    await prisma.blockchainBlock.create({
      data: {
        blockNumber: i,
        blockType: def.blockType,
        refId: def.refId,
        refCode: def.refCode,
        prevHash: bPrevHash,
        merkleRoot,
        txHash,
        blockHash,
        validatorSignature,
        smartContractStatus: "VERIFIED",
        payloadJson,
        carbonKgPerBatch: def.carbonKgPerBatch,
        minedAtIso,
        createdAt: tsDate,
      },
    });
    bPrevHash = blockHash;
  }

  // 11. V6.0 AI Computer Vision Events (CAM-01 PPE & CAM-02 Packaging QC)
  await prisma.visionEvent.createMany({
    data: [
      {
        cameraCode: "CAM-01",
        cameraName: "CAM-01 (An toàn Lao động PPE & LOTO)",
        eventType: "PPE_COMPLIANT",
        label: "Nhân sự tuần tra trang bị đủ Mũ bảo hộ & Áo phản quang",
        confidence: 98.4,
        actionTaken: "Đạt chuẩn PPE — Cho phép tiếp cận khu vực Bồn áp suất",
        severity: "INFO",
        createdAt: new Date(now - 900_000),
      },
      {
        cameraCode: "CAM-02",
        cameraName: "CAM-02 (Kiểm định Đóng gói AI QC)",
        eventType: "QC_PASS",
        label: "Lô đóng chai Line 01: 120/120 chai đạt chuẩn siết nắp & nhãn",
        confidence: 99.1,
        actionTaken: "Cho phép thông qua băng chuyền đóng thùng",
        severity: "INFO",
        createdAt: new Date(now - 600_000),
      },
      {
        cameraCode: "CAM-02",
        cameraName: "CAM-02 (Kiểm định Đóng gói AI QC)",
        eventType: "QC_REJECT",
        label: "Phát hiện 01 chai đóng nắp lệch trên băng chuyền #02",
        confidence: 96.8,
        actionTaken: "Kích hoạt tay gạt khí nén loại bỏ chai lỗi tự động",
        severity: "WARN",
        createdAt: new Date(now - 420_000),
      },
      {
        cameraCode: "CAM-01",
        cameraName: "CAM-01 (An toàn Lao động PPE & LOTO)",
        eventType: "PPE_VIOLATION",
        label: "Cảnh báo: Phát hiện người không đội mũ bảo hộ gần vùng LOTO",
        confidence: 97.2,
        actionTaken: "Phát còi cảnh báo hiện trường & ghi nhận nhật ký HSE",
        severity: "WARN",
        createdAt: new Date(now - 180_000),
      },
    ],
  });

  console.log("✅ Seed V6.0 hoàn tất: 4 Tài khoản, 8 Thiết bị VSIP-02, 6 Phụ tùng CMMS, 5 Blockchain Blocks (Genesis + 3 HACCP + QCVN), 4 Vision Events, Sổ cái SHA-256 & 2 Biên bản Ca trực!");
}

main()
  .catch((e) => {
    console.error("❌ Lỗi seed dữ liệu:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
