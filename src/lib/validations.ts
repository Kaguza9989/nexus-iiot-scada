import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email("Email không hợp lệ").max(120),
  password: z.string().min(6, "Mật khẩu tối thiểu 6 ký tự").max(100),
});

export const deviceCommandSchema = z.object({
  deviceCode: z.enum(["MTR-01", "PMP-01", "VLV-01", "FAN-01"]),
  powerOn: z.boolean().optional(),
  frequencyHz: z.number().min(0).max(60).optional(),
  valvePercent: z.number().min(0).max(100).optional(),
  fanSpeed: z.number().min(0).max(100).optional(),
});

export const faultInjectSchema = z.object({
  faultType: z.enum([
    "MOTOR_JAM_OVERHEAT",
    "TOXIC_GAS_LEAK",
    "BEARING_DEGRADATION",
    "CLEAR_FAULTS",
  ]),
});

export const eStopSchema = z.object({
  action: z.enum(["TRIGGER", "RESET"]),
  confirmationCode: z.string().min(2).max(30),
});

export const createRuleSchema = z.object({
  name: z.string().min(3, "Tên luật tối thiểu 3 ký tự").max(120),
  description: z.string().max(400).optional().nullable(),
  sourceDeviceCode: z.string().min(2).max(30),
  metricKey: z.enum([
    "temperatureC",
    "vibrationMmS",
    "rpm",
    "pressureBar",
    "pm25UgM3",
    "coPpm",
    "nh3Ppm",
    "phLevel",
  ]),
  operator: z.enum([">", ">=", "<", "<="]),
  threshold: z.number(),
  targetDeviceCode: z.enum(["MTR-01", "PMP-01", "VLV-01", "FAN-01"]),
  targetAction: z.enum([
    "OPEN_VALVE_100",
    "STOP_MOTOR",
    "START_EXHAUST_FAN",
    "CLOSE_VALVE_0",
    "TRIGGER_ALARM_ONLY",
  ]),
  severity: z.enum(["INFO", "WARNING", "CRITICAL"]).default("CRITICAL"),
  cooldownSec: z.number().int().min(3).max(300).default(15),
});

export const toggleRuleSchema = z.object({
  enabled: z.boolean(),
});

export const alarmActionSchema = z.object({
  status: z.enum(["ACK", "CLEARED"]),
  ackNote: z.string().max(300).optional(),
});

export const lotoSchema = z.object({
  deviceCode: z.enum(["MTR-01", "PMP-01", "VLV-01", "FAN-01"]),
  lotoLocked: z.boolean(),
  reason: z.string().max(240).optional(),
});

export const shiftHandoverSchema = z.object({
  nextEngineerName: z.string().min(2, "Vui lòng nhập tên Kỹ sư nhận ca").max(100),
  handoverNotes: z.string().min(4, "Ghi chú bàn giao tối thiểu 4 ký tự").max(1000),
  safetyChecklist: z.array(z.string()).default([]),
});

export const edgeIngestSchema = z.object({
  deviceCode: z.string().min(2).max(40).optional(),
  temperatureC: z.number().min(-60).max(250).optional(),
  vibrationMmS: z.number().min(0).max(60).optional(),
  rpm: z.number().min(0).max(5000).optional(),
  currentAmp: z.number().min(0).max(500).optional(),
  pressureBar: z.number().min(0).max(50).optional(),
  flowRateLpm: z.number().min(0).max(5000).optional(),
  tankLevelPct: z.number().min(0).max(100).optional(),
  valveOpenPct: z.number().min(0).max(100).optional(),
  pm25UgM3: z.number().min(0).max(1000).optional(),
  coPpm: z.number().min(0).max(1000).optional(),
  nh3Ppm: z.number().min(0).max(1000).optional(),
  humidityPct: z.number().min(0).max(100).optional(),
  phLevel: z.number().min(0).max(14).optional(),
  wastewaterFlowLpm: z.number().min(0).max(5000).optional(),
});

export const startBatchSchema = z.object({
  recipeKey: z.enum([
    "MILK_PASTEURIZATION_75C",
    "JUICE_UHT_121C",
    "AUTO_CIP_CLEANING",
  ]),
  volumeLiters: z.number().int().min(500).max(10000).optional(),
});

export const createWorkOrderSchema = z.object({
  deviceCode: z.string().min(2).max(30),
  title: z.string().min(4, "Tiêu đề phiếu tối thiểu 4 ký tự").max(160),
  rootCause: z.string().min(4, "Mô tả nguyên nhân tối thiểu 4 ký tự").max(500),
  spareParts: z.string().max(200).default("Kiểm tra & cân chỉnh cơ điện"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("HIGH"),
  assigneeName: z.string().min(2).max(100).default("KTV. Phạm Minh Tuấn"),
  source: z.enum(["MANUAL", "AUTO_INTERLOCK", "PREDICTIVE_AI"]).default("MANUAL"),
});

export const updateWorkOrderSchema = z.object({
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED"]),
  spareParts: z.string().max(200).optional(),
});

export const setTariffSchema = z.object({
  tariffType: z.enum(["NORMAL", "PEAK"]),
});
