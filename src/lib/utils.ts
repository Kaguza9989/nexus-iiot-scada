import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function maskDeviceToken(token: string): string {
  if (!token || token.length <= 8) return "••••••••";
  return `${token.slice(0, 4)}••••••${token.slice(-4)}`;
}

export function safeJsonParse<T>(json: string | null | undefined, fallback: T): T {
  if (!json) return fallback;
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}

export const ROLE_LABELS: Record<string, string> = {
  PLANT_DIRECTOR: "Giám đốc Nhà máy",
  CONTROL_ENGINEER: "Kỹ sư Điều khiển SCADA",
  SAFETY_AUDITOR: "Thanh tra An toàn & Môi trường",
  VIEWER: "Nhân viên Giám sát (Chỉ xem)",
};

export const METRIC_LABELS: Record<string, string> = {
  temperatureC: "Nhiệt độ (°C)",
  vibrationMmS: "Độ rung (mm/s)",
  rpm: "Tốc độ quay (RPM)",
  pressureBar: "Áp suất (Bar)",
  pm25UgM3: "Bụi mịn PM2.5 (µg/m³)",
  coPpm: "Khí độc CO (ppm)",
  nh3Ppm: "Khí độc NH3 (ppm)",
  phLevel: "Độ pH nước thải",
};

export const METRIC_DISPLAY: Record<string, { label: string; unit: string }> = {
  temperatureC: { label: "Nhiệt độ", unit: "°C" },
  vibrationMmS: { label: "Độ rung", unit: "mm/s" },
  rpm: { label: "Tốc độ quay", unit: "RPM" },
  currentAmp: { label: "Dòng điện", unit: "A" },
  pressureBar: { label: "Áp suất", unit: "Bar" },
  flowRateLpm: { label: "Lưu lượng bơm", unit: "L/phút" },
  tankLevelPct: { label: "Mực bồn", unit: "%" },
  valveOpenPct: { label: "Độ mở van", unit: "%" },
  pm25UgM3: { label: "Bụi mịn PM2.5", unit: "µg/m³" },
  coPpm: { label: "Khí CO", unit: "ppm" },
  nh3Ppm: { label: "Khí NH3", unit: "ppm" },
  humidityPct: { label: "Độ ẩm", unit: "%" },
  phLevel: { label: "Độ pH", unit: "pH" },
  wastewaterFlowLpm: { label: "Lưu lượng xả", unit: "L/phút" },
};

export const ACTION_LABELS: Record<string, string> = {
  OPEN_VALVE_100: "Mở Van làm mát 100%",
  STOP_MOTOR: "Ngắt rơ-le Động cơ khẩn cấp",
  START_EXHAUST_FAN: "Bật Quạt hút khẩn cấp 100%",
  CLOSE_VALVE_0: "Đóng Van điện từ 0%",
  TRIGGER_ALARM_ONLY: "Phát cảnh báo SCADA",
};

export const QCVN_THRESHOLDS = {
  pm25Max: 50,
  coMax: 30,
  nh3Max: 25,
  phMin: 6.0,
  phMax: 9.0,
  motorTempWarn: 85,
  motorTempTrip: 95,
  motorVibWarn: 4.5,
  motorVibTrip: 7.1,
};

export function formatVnd(amount: number): string {
  return new Intl.NumberFormat("vi-VN").format(Math.round(amount)) + " đ";
}

export const ALARM_PRIORITY_LABELS: Record<string, string> = {
  HIGH_HIGH: "Khẩn cấp (High-High)",
  HIGH: "Cảnh báo Cao (High)",
  LOW: "Thông tin (Low)",
};

export interface ShiftInfo {
  shiftCode: "SHIFT_1" | "SHIFT_2" | "SHIFT_3";
  shiftName: string;
  timeRange: string;
}

export function getCurrentShiftInfo(date = new Date()): ShiftInfo {
  const hour = date.getHours();
  if (hour >= 6 && hour < 14) {
    return {
      shiftCode: "SHIFT_1",
      shiftName: "Ca 1 (06:00 - 14:00)",
      timeRange: "06:00 - 14:00",
    };
  }
  if (hour >= 14 && hour < 22) {
    return {
      shiftCode: "SHIFT_2",
      shiftName: "Ca 2 (14:00 - 22:00)",
      timeRange: "14:00 - 22:00",
    };
  }
  return {
    shiftCode: "SHIFT_3",
    shiftName: "Ca 3 (22:00 - 06:00)",
    timeRange: "22:00 - 06:00",
  };
}
