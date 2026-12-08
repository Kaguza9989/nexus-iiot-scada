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
  status: z.enum(["ACKNOWLEDGED", "RESOLVED"]),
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
