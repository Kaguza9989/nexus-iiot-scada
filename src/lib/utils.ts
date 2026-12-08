import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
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

export const ACTION_LABELS: Record<string, string> = {
  OPEN_VALVE_100: "Mở Van làm mát 100%",
  STOP_MOTOR: "Ngắt rơ-le Động cơ khẩn cấp",
  START_EXHAUST_FAN: "Bật Quạt hút khẩn cấp 100%",
  CLOSE_VALVE_0: "Đóng Van điện từ 0%",
  TRIGGER_ALARM_ONLY: "Phát cảnh báo SCADA",
};

export const QCVN_THRESHOLDS = {
  pm25Max: 50, // QCVN 05:2023/BTNMT
  coMax: 30, // QCVN 05:2023/BTNMT
  nh3Max: 25, // QCVN 06:2009/BTNMT
  phMin: 6.0, // QCVN 40:2011/BTNMT Cột A
  phMax: 9.0,
  motorTempWarn: 85,
  motorTempTrip: 95,
  motorVibWarn: 4.5,
  motorVibTrip: 7.1,
};
