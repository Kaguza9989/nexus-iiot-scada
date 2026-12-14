import http from "node:http";
import https from "node:https";
import type { SessionPayload } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getCurrentShiftInfo, QCVN_THRESHOLDS } from "@/lib/utils";
import { plantEngine } from "@/server/engine/plant-engine";
import {
  mintBlockchainBlock,
  restoreTamperedBlock,
  simulateTamper,
  verifyBlockchain,
} from "@/server/services/blockchain.service";
import {
  appendSignedAuditLog,
  verifyLedgerIntegrity,
} from "@/server/services/ledger.service";

export interface ExecutedAction {
  tool: string;
  label: string;
  ok: boolean;
  detail: string;
}

export interface UiAction {
  navigateTo?: string;
  wallboardMode?: boolean;
  selectDevice?: string;
  openDrawer?: "SHIFT_HANDOVER" | "AI_ADVISOR" | "COMMAND_PALETTE" | "CLOSE_ALL";
  toggleSound?: boolean;
}

export interface PendingAriaConfirmation {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  title: string;
  deviceLabel: string;
  actionLabel: string;
  consequence: string;
  severity: "WARNING" | "CRITICAL";
}

export interface CopilotReply {
  answer: string;
  engine: "ARIA_LIVE_LLM" | "ARIA_OFFLINE_ENGINE";
  model?: string;
  generatedAt: string;
  executedActions?: ExecutedAction[];
  pendingConfirmations?: PendingAriaConfirmation[];
  uiActions?: UiAction[];
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

interface OpenAiToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

const DEFAULT_AI_BASE_URL = "https://ai.starimg.ru/v1";
const DEFAULT_MODEL_ID = "gemini-3.8-flash";

const globalForAria = globalThis as unknown as {
  __nexusAriaModelCache?: Map<string, string>;
};

const modelCache =
  globalForAria.__nexusAriaModelCache ?? new Map<string, string>();
globalForAria.__nexusAriaModelCache = modelCache;

const ARIA_TOOLS = [
  {
    type: "function" as const,
    function: {
      name: "control_device",
      description:
        "Điều khiển thiết bị Phân khu A: bật/tắt nguồn, đặt tần số biến tần MTR-01 (0-60 Hz), chỉnh độ mở van làm mát VLV-01 (0-100%), hoặc chỉnh tốc độ quạt hút FAN-01 (0-100%). Nếu mở/đóng van hết công suất thì đặt valvePercent=100 hoặc 0.",
      parameters: {
        type: "object",
        properties: {
          deviceCode: {
            type: "string",
            enum: ["MTR-01", "PMP-01", "VLV-01", "FAN-01"],
          },
          powerOn: { type: "boolean" },
          frequencyHz: { type: "number" },
          valvePercent: { type: "number" },
          fanSpeed: { type: "number" },
        },
        required: ["deviceCode"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "set_pid_control",
      description:
        "Bật hoặc tắt bộ điều khiển vòng kín PID Auto cho hệ thống điều nhiệt, chỉnh Setpoint nhiệt độ (40-85°C) hoặc các hệ số Kp, Ki, Kd.",
      parameters: {
        type: "object",
        properties: {
          enabled: { type: "boolean" },
          setpointTempC: { type: "number" },
          kp: { type: "number" },
          ki: { type: "number" },
          kd: { type: "number" },
        },
        required: ["enabled"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "set_device_loto",
      description:
        "Khóa hoặc mở khóa an toàn bảo trì LOTO cho từng thiết bị (MTR-01, PMP-01, VLV-01, FAN-01) hoặc tất cả cùng lúc (ALL).",
      parameters: {
        type: "object",
        properties: {
          deviceCode: {
            type: "string",
            enum: ["MTR-01", "PMP-01", "VLV-01", "FAN-01", "ALL"],
          },
          lotoLocked: { type: "boolean" },
          reason: { type: "string" },
        },
        required: ["deviceCode", "lotoLocked"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "trigger_estop",
      description:
        "Kích hoạt dừng khẩn cấp toàn dây chuyền (TRIGGER) hoặc khôi phục lại trạng thái sau E-STOP (RESET).",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["TRIGGER", "RESET"] },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "trigger_fault_test",
      description:
        "Chạy kịch bản diễn tập sự cố FAT/SAT (MOTOR_JAM_OVERHEAT, TOXIC_GAS_LEAK, BEARING_DEGRADATION) hoặc xóa toàn bộ sự cố để phục hồi (CLEAR_FAULTS).",
      parameters: {
        type: "object",
        properties: {
          faultType: {
            type: "string",
            enum: [
              "MOTOR_JAM_OVERHEAT",
              "TOXIC_GAS_LEAK",
              "BEARING_DEGRADATION",
              "CLEAR_FAULTS",
            ],
          },
        },
        required: ["faultType"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "manage_isa182_alarms",
      description:
        "Quản lý, xác nhận (ACK) hoặc xóa xử lý xong (CLEAR) các Cảnh báo ISA-18.2 / Nhật ký cảnh báo ISA trên web. Dùng ngay công cụ này khi người dùng nói xác nhận cảnh báo ISA, clear alarm, xử lý báo động hoặc xem danh sách cảnh báo ISA.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["ACK_ALL", "CLEAR_ALL", "ACK_BY_DEVICE", "CLEAR_BY_DEVICE", "LIST"],
            description:
              "ACK_ALL để xác nhận toàn bộ cảnh báo chưa xác nhận; CLEAR_ALL để xóa sạch toàn bộ cảnh báo đang mở (UNACK & ACK -> CLEARED); ACK_BY_DEVICE/CLEAR_BY_DEVICE theo 1 thiết bị; LIST để xem danh sách.",
          },
          deviceCode: {
            type: "string",
            description: "Mã thiết bị (bắt buộc khi dùng ACK_BY_DEVICE hoặc CLEAR_BY_DEVICE)",
          },
          ackNote: {
            type: "string",
            description: "Ghi chú xác nhận cảnh báo ISA-18.2",
          },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "manage_automation_rules",
      description:
        "Quản lý Luật Tự động hóa cảnh báo & phản xạ thiết bị tại trang /rules: tạo luật mới (CREATE), bật/tắt toàn bộ (ENABLE_ALL/DISABLE_ALL), bật/tắt hoặc xóa theo tên (TOGGLE_BY_NAME/DELETE_BY_NAME), hoặc liệt kê luật (LIST).",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: [
              "CREATE",
              "ENABLE_ALL",
              "DISABLE_ALL",
              "TOGGLE_BY_NAME",
              "DELETE_BY_NAME",
              "LIST",
            ],
          },
          name: { type: "string", description: "Tên luật" },
          enabled: { type: "boolean", description: "Dùng với TOGGLE_BY_NAME" },
          sourceDeviceCode: {
            type: "string",
            enum: [
              "MTR-01",
              "PMP-01",
              "VLV-01",
              "FAN-01",
              "ENV-COLD",
              "ENV-GAS",
              "ENV-PM25",
              "ENV-WW",
            ],
          },
          metricKey: {
            type: "string",
            enum: [
              "temperatureC",
              "vibrationMmS",
              "rpm",
              "pressureBar",
              "pm25UgM3",
              "coPpm",
              "nh3Ppm",
              "phLevel",
            ],
          },
          operator: { type: "string", enum: [">", ">=", "<", "<="] },
          threshold: { type: "number" },
          targetDeviceCode: {
            type: "string",
            enum: ["MTR-01", "PMP-01", "VLV-01", "FAN-01"],
          },
          targetAction: {
            type: "string",
            enum: [
              "OPEN_VALVE_100",
              "STOP_MOTOR",
              "START_EXHAUST_FAN",
              "CLOSE_VALVE_0",
              "TRIGGER_ALARM_ONLY",
            ],
          },
          severity: { type: "string", enum: ["INFO", "WARNING", "CRITICAL"] },
          cooldownSec: { type: "number" },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "set_ems_tariff",
      description:
        "Chuyển đổi biểu giá điện EVN giữa giờ bình thường (NORMAL) và giờ cao điểm (PEAK).",
      parameters: {
        type: "object",
        properties: {
          tariffType: { type: "string", enum: ["NORMAL", "PEAK"] },
        },
        required: ["tariffType"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "manage_mes_batch",
      description:
        "Khởi chạy mẻ sản xuất thanh trùng/UHT/CIP mới (START) hoặc hủy bỏ mẻ đang chạy (ABORT).",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["START", "ABORT"] },
          recipeKey: {
            type: "string",
            enum: [
              "MILK_PASTEURIZATION_75C",
              "JUICE_UHT_121C",
              "AUTO_CIP_CLEANING",
            ],
          },
          volumeLiters: { type: "number" },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "manage_cmms",
      description:
        "Quản lý Bảo trì Thiết bị CMMS: tạo phiếu bảo trì mới (CREATE_ORDER), cập nhật trạng thái phiếu theo mã ticket hoặc toàn bộ (UPDATE_STATUS / COMPLETE_ALL_OPEN), nhập thêm tồn kho phụ tùng (RESTOCK_PART), hoặc xem danh sách phiếu (LIST_ORDERS).",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: [
              "CREATE_ORDER",
              "UPDATE_STATUS",
              "COMPLETE_ALL_OPEN",
              "RESTOCK_PART",
              "LIST_ORDERS",
            ],
          },
          ticketCode: { type: "string", description: "Mã phiếu như WO-123456" },
          status: {
            type: "string",
            enum: ["PENDING", "IN_PROGRESS", "COMPLETED"],
          },
          deviceCode: {
            type: "string",
            enum: [
              "MTR-01",
              "PMP-01",
              "VLV-01",
              "FAN-01",
              "ENV-COLD",
              "ENV-GAS",
              "ENV-PM25",
              "ENV-WW",
            ],
          },
          title: { type: "string" },
          rootCause: { type: "string" },
          priority: {
            type: "string",
            enum: ["LOW", "MEDIUM", "HIGH", "URGENT"],
          },
          sku: { type: "string", description: "Mã phụ tùng SKU khi nhập kho" },
          deltaQty: { type: "number", description: "Số lượng phụ tùng nhập thêm" },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "mint_qcvn_block",
      description:
        "CHỈ DÙNG khi người dùng yêu cầu rõ ràng là ghi nhận / đúc Khối Quan trắc Môi trường QCVN 40 lên Chuỗi khối Blockchain. KHÔNG BAO GIỜ dùng cho cảnh báo ISA-18.2.",
      parameters: {
        type: "object",
        properties: {
          note: { type: "string" },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "test_blockchain_integrity",
      description:
        "Kiểm định toàn vẹn chuỗi Blockchain (VERIFY), giả lập sửa trộm dữ liệu trên Block mới nhất (TAMPER_LATEST), hoặc khôi phục toàn bộ Block bị sửa trộm (RESTORE_ALL).",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["VERIFY", "TAMPER_LATEST", "RESTORE_ALL"],
          },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "trigger_vision_event",
      description:
        "Ghi nhận / giả lập sự kiện Giám sát Thị giác AI trên CAM-01 (An toàn PPE: PPE_VIOLATION/PPE_COMPLIANT) hoặc CAM-02 (Đóng gói QC: QC_REJECT/QC_PASS).",
      parameters: {
        type: "object",
        properties: {
          cameraCode: { type: "string", enum: ["CAM-01", "CAM-02"] },
          eventType: {
            type: "string",
            enum: ["PPE_VIOLATION", "PPE_COMPLIANT", "QC_REJECT", "QC_PASS"],
          },
          label: { type: "string" },
        },
        required: ["cameraCode", "eventType"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "sign_shift_handover",
      description:
        "Ký và lưu biên bản Bàn giao Ca trực chính thức vào CSDL & Nhật ký SOE.",
      parameters: {
        type: "object",
        properties: {
          nextEngineerName: { type: "string", description: "Tên Kỹ sư nhận ca" },
          handoverNotes: { type: "string", description: "Nội dung ghi chú bàn giao ca" },
          safetyChecklist: {
            type: "array",
            items: { type: "string" },
          },
        },
        required: ["handoverNotes"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "verify_audit_ledger",
      description:
        "Kiểm định toàn vẹn chuỗi băm SHA-256 Sổ cái Nhật ký SOE và Dữ liệu Quan trắc Môi trường QCVN 40 (trang /audit).",
      parameters: {
        type: "object",
        properties: {},
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "run_what_if_simulation",
      description:
        "Chạy mô phỏng dự báo What-If Sandbox 60 chu kỳ với tải sản xuất, nhiệt độ môi trường, bật/tắt PID và biểu giá điện để đánh giá đỉnh nhiệt & chi phí.",
      parameters: {
        type: "object",
        properties: {
          productionLoadPct: { type: "number" },
          ambientTempC: { type: "number" },
          usePidAuto: { type: "boolean" },
          tariffType: { type: "string", enum: ["NORMAL", "PEAK"] },
          valveOverridePct: { type: "number" },
        },
        required: ["productionLoadPct", "ambientTempC"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "control_ui",
      description:
        "Điều hướng chuyển trang trên web, bật/tắt Wallboard toàn màn hình, mở ngăn chi tiết thiết bị, mở/đóng hộp thoại Bàn giao Ca / Chẩn đoán / Tìm lệnh Ctrl+K, hoặc bật/tắt âm thanh còi cảnh báo.",
      parameters: {
        type: "object",
        properties: {
          navigateTo: {
            type: "string",
            enum: [
              "/scada",
              "/mes",
              "/ems",
              "/analytics",
              "/cmms",
              "/rules",
              "/vision",
              "/blockchain",
              "/audit",
              "/hardware",
            ],
          },
          wallboardMode: { type: "boolean" },
          selectDevice: {
            type: "string",
            enum: [
              "MTR-01",
              "PMP-01",
              "VLV-01",
              "FAN-01",
              "ENV-COLD",
              "ENV-GAS",
              "ENV-PM25",
              "ENV-WW",
            ],
          },
          openDrawer: {
            type: "string",
            enum: ["SHIFT_HANDOVER", "AI_ADVISOR", "COMMAND_PALETTE", "CLOSE_ALL"],
          },
          toggleSound: { type: "boolean" },
        },
      },
    },
  },
];

function normalizeAiBaseUrl(raw?: string): string {
  const cleaned = (raw || "").trim().replace(/\/+$/, "");
  if (!cleaned) {
    return DEFAULT_AI_BASE_URL;
  }
  if (/^https?:\/\/starimg\.ru$/i.test(cleaned)) {
    return DEFAULT_AI_BASE_URL;
  }
  if (/\/v1$/i.test(cleaned)) {
    return cleaned;
  }
  return `${cleaned}/v1`;
}

async function requestJsonIpv4<T>(
  urlStr: string,
  opts: {
    method: "GET" | "POST";
    headers?: Record<string, string>;
    body?: string;
    timeoutMs: number;
  }
): Promise<{ ok: boolean; status: number; data: T | null; rawText: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const transport = parsed.protocol === "http:" ? http : https;
    const reqHeaders: Record<string, string> = {
      Accept: "application/json",
      ...(opts.headers || {}),
    };
    if (opts.body !== undefined) {
      reqHeaders["Content-Length"] = String(Buffer.byteLength(opts.body, "utf8"));
    }

    const req = transport.request(
      parsed,
      {
        method: opts.method,
        family: 4,
        headers: reqHeaders,
        timeout: opts.timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          const rawText = Buffer.concat(chunks).toString("utf8");
          const status = res.statusCode ?? 0;
          const ok = status >= 200 && status < 300;
          let data: T | null = null;
          try {
            data = JSON.parse(rawText) as T;
          } catch {
            data = null;
          }
          resolve({ ok, status, data, rawText });
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error(`Timeout after ${opts.timeoutMs}ms`));
    });
    req.on("error", (err) => reject(err));

    if (opts.body !== undefined) {
      req.write(opts.body, "utf8");
    }
    req.end();
  });
}

async function resolveBestModelId(baseUrl: string, apiKey: string): Promise<string> {
  const cacheKey = `${baseUrl}:${apiKey.slice(0, 12)}`;
  const cached = modelCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const res = await requestJsonIpv4<{
      data?: Array<{ id?: string }>;
      models?: Array<{ id?: string; slug?: string }>;
    }>(`${baseUrl}/models`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      timeoutMs: 6_000,
    });

    if (res.ok && res.data) {
      const payload = res.data;
      const ids: string[] = [];
      for (const item of payload.data ?? []) {
        if (item.id) ids.push(item.id);
      }
      for (const item of payload.models ?? []) {
        if (item.id) ids.push(item.id);
        else if (item.slug) ids.push(item.slug);
      }

      if (ids.length > 0) {
        const picked =
          ids.find((id) => /gemini-3\.8/i.test(id)) ||
          ids.find((id) => /hydrogen/i.test(id)) ||
          ids.find((id) => /neon/i.test(id)) ||
          ids.find((id) => /gemini/i.test(id)) ||
          ids[0] ||
          DEFAULT_MODEL_ID;

        modelCache.set(cacheKey, picked);
        return picked;
      }
    }
  } catch (err) {
    console.warn("[ARIA_MODEL_DISCOVERY_FALLBACK]", err instanceof Error ? err.message : err);
  }

  modelCache.set(cacheKey, DEFAULT_MODEL_ID);
  return DEFAULT_MODEL_ID;
}

function extractChatContent(rawContent: unknown): string {
  if (typeof rawContent === "string") {
    return rawContent.trim();
  }
  if (Array.isArray(rawContent)) {
    return rawContent
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part) {
          return String((part as { text?: unknown }).text ?? "");
        }
        return "";
      })
      .join("\n")
      .trim();
  }
  return "";
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function isReadOnlyAriaCall(
  toolName: string,
  args: Record<string, unknown>
): boolean {
  if (
    toolName === "control_ui" ||
    toolName === "verify_audit_ledger" ||
    toolName === "run_what_if_simulation"
  ) {
    return true;
  }
  if (toolName === "manage_isa182_alarms" && args.action === "LIST") {
    return true;
  }
  if (toolName === "manage_automation_rules" && args.action === "LIST") {
    return true;
  }
  if (toolName === "manage_cmms" && args.action === "LIST_ORDERS") {
    return true;
  }
  if (toolName === "test_blockchain_integrity" && args.action === "VERIFY") {
    return true;
  }
  return false;
}

function detectDangerousAriaTool(
  toolName: string,
  args: Record<string, unknown>
): PendingAriaConfirmation | null {
  const id = `aria-confirm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  if (toolName === "trigger_estop" && args.action !== "RESET") {
    return {
      id,
      tool: toolName,
      args,
      title: "Xác nhận Kích hoạt E-STOP Toàn Phân khu A",
      deviceLabel: "ZONE_A_ALL (MTR-01, PMP-01, VLV-01)",
      actionLabel: "Kích hoạt Dừng Khẩn Cấp (E-STOP)",
      consequence:
        "Sẽ ngắt toàn bộ rơ-le động cơ/bơm Phân khu A, mở Van xả áp 100% và hủy mẻ MES đang chạy.",
      severity: "CRITICAL",
    };
  }
  if (toolName === "trigger_fault_test" && args.faultType !== "CLEAR_FAULTS") {
    return {
      id,
      tool: toolName,
      args,
      title: "Xác nhận Diễn tập Sự cố FAT/SAT",
      deviceLabel: String(args.faultType || "SCENARIO"),
      actionLabel: `Kích hoạt sự cố ${String(args.faultType)}`,
      consequence:
        "Có thể kích hoạt Auto-Interlock ngắt tải khẩn cấp, bật còi báo động và tạo phiếu bảo trì CMMS.",
      severity: "CRITICAL",
    };
  }
  if (toolName === "set_device_loto" && Boolean(args.lotoLocked)) {
    const dev = String(args.deviceCode || "ALL");
    return {
      id,
      tool: toolName,
      args,
      title: `Xác nhận Khóa An toàn LOTO (${dev})`,
      deviceLabel: dev,
      actionLabel: `Áp dụng Khóa LOTO trên ${dev}`,
      consequence:
        "Thiết bị sẽ bị ngắt tải ngay và chặn mọi lệnh bật máy từ xa / MES cho đến khi Kỹ sư gỡ thẻ LOTO.",
      severity: "WARNING",
    };
  }
  if (toolName === "control_device") {
    const dev = String(args.deviceCode || "");
    if (args.powerOn === false && (dev === "MTR-01" || dev === "PMP-01")) {
      return {
        id,
        tool: toolName,
        args,
        title: `Xác nhận Tắt ${dev}`,
        deviceLabel: dev,
        actionLabel: `Ngắt nguồn ${dev}`,
        consequence:
          "Sẽ dừng truyền động hoặc bơm thanh trùng ngay lập tức, ảnh hưởng lưu lượng và áp suất dây chuyền.",
        severity: "WARNING",
      };
    }
    if (dev === "MTR-01" && typeof args.frequencyHz === "number" && args.frequencyHz >= 52) {
      return {
        id,
        tool: toolName,
        args,
        title: "Xác nhận Chạy Tần số Cao (>= 52 Hz)",
        deviceLabel: "MTR-01",
        actionLabel: `Đặt biến tần ${args.frequencyHz} Hz`,
        consequence:
          "Chạy tải cao làm tăng dòng điện, độ rung vòng bi và nhiệt độ cuộn dây nhanh.",
        severity: "WARNING",
      };
    }
    if (dev === "VLV-01" && typeof args.valvePercent === "number" && args.valvePercent <= 15) {
      return {
        id,
        tool: toolName,
        args,
        title: "Xác nhận Đóng Van Giải nhiệt <= 15%",
        deviceLabel: "VLV-01",
        actionLabel: `Đặt độ mở van ${args.valvePercent}%`,
        consequence:
          "Giảm lưu lượng nước làm mát có thể làm nhiệt độ động cơ MTR-01 tăng cao.",
        severity: "WARNING",
      };
    }
  }
  return null;
}

async function executeAriaTool(
  call: OpenAiToolCall,
  actor: SessionPayload | undefined,
  ipAddress: string,
  allowDangerous = false
): Promise<{
  action: ExecutedAction;
  pendingConfirmation?: PendingAriaConfirmation;
  uiAction?: UiAction;
  rawResult: Record<string, unknown>;
}> {
  const toolName = call.function.name;
  let args: Record<string, unknown> = {};
  try {
    args = JSON.parse(call.function.arguments || "{}") as Record<string, unknown>;
  } catch {
    args = {};
  }

  if (toolName === "control_ui") {
    const uiAction: UiAction = {};
    const parts: string[] = [];
    if (typeof args.navigateTo === "string" && args.navigateTo.startsWith("/")) {
      uiAction.navigateTo = args.navigateTo;
      parts.push(`Chuyển tới ${args.navigateTo}`);
    }
    if (typeof args.wallboardMode === "boolean") {
      uiAction.wallboardMode = args.wallboardMode;
      parts.push(args.wallboardMode ? "Bật Wallboard" : "Tắt Wallboard");
    }
    if (typeof args.selectDevice === "string") {
      uiAction.selectDevice = args.selectDevice;
      parts.push(`Mở thiết bị ${args.selectDevice}`);
    }
    if (
      args.openDrawer === "SHIFT_HANDOVER" ||
      args.openDrawer === "AI_ADVISOR" ||
      args.openDrawer === "COMMAND_PALETTE" ||
      args.openDrawer === "CLOSE_ALL"
    ) {
      uiAction.openDrawer = args.openDrawer;
      parts.push(`Hộp thoại: ${args.openDrawer}`);
    }
    if (typeof args.toggleSound === "boolean") {
      uiAction.toggleSound = args.toggleSound;
      parts.push(args.toggleSound ? "Bật còi cảnh báo" : "Tắt còi cảnh báo");
    }

    const detail = parts.join(" • ") || "Cập nhật giao diện";
    return {
      action: { tool: toolName, label: detail, ok: true, detail },
      uiAction,
      rawResult: { ok: true, uiAction },
    };
  }

  const canOperate =
    actor &&
    (actor.role === "PLANT_DIRECTOR" || actor.role === "CONTROL_ENGINEER");

  if (!isReadOnlyAriaCall(toolName, args) && (!actor || !canOperate)) {
    const errorMsg =
      "Tài khoản hiện tại không có quyền phát lệnh điều khiển OT/nghiệp vụ (yêu cầu Giám đốc hoặc Kỹ sư SCADA).";
    return {
      action: {
        tool: toolName,
        label: `Từ chối quyền (${toolName})`,
        ok: false,
        detail: errorMsg,
      },
      rawResult: { ok: false, error: errorMsg },
    };
  }

  if (!allowDangerous) {
    const dangerous = detectDangerousAriaTool(toolName, args);
    if (dangerous) {
      return {
        action: {
          tool: toolName,
          label: `Chờ xác nhận: ${dangerous.actionLabel}`,
          ok: false,
          detail: `${dangerous.title} — Cần người vận hành xác nhận trước khi thực thi.`,
        },
        pendingConfirmation: dangerous,
        rawResult: {
          ok: false,
          requiresUserConfirmation: true,
          message:
            "Thao tác này thuộc nhóm lệnh nguy hiểm, không thể tự thực thi. Đã tạo yêu cầu chờ người vận hành nhấn xác nhận trên giao diện.",
        },
      };
    }
  }

  try {
    await plantEngine.ensureInitialized();

    switch (toolName) {
      case "control_device": {
        const deviceCode = String(args.deviceCode || "");
        const valvePercent =
          typeof args.valvePercent === "number"
            ? clamp(Math.round(args.valvePercent), 0, 100)
            : undefined;
        const frequencyHz =
          typeof args.frequencyHz === "number"
            ? clamp(Number(args.frequencyHz.toFixed(1)), 0, 60)
            : undefined;
        const fanSpeed =
          typeof args.fanSpeed === "number"
            ? clamp(Math.round(args.fanSpeed), 0, 100)
            : undefined;
        const powerOn =
          typeof args.powerOn === "boolean" ? args.powerOn : undefined;

        const snapBefore = plantEngine.getSnapshot();
        let pidAutoDisabled = false;
        if (deviceCode === "VLV-01" && valvePercent !== undefined && snapBefore.pid.enabled) {
          await plantEngine.updatePidConfig(
            {
              enabled: false,
              setpointTempC: snapBefore.pid.setpointTempC,
              kp: snapBefore.pid.kp,
              ki: snapBefore.pid.ki,
              kd: snapBefore.pid.kd,
            },
            actor!,
            ipAddress
          );
          pidAutoDisabled = true;
        }

        const updated = await plantEngine.sendCommand(
          {
            deviceCode,
            ...(powerOn !== undefined ? { powerOn } : {}),
            ...(frequencyHz !== undefined ? { frequencyHz } : {}),
            ...(valvePercent !== undefined ? { valvePercent } : {}),
            ...(fanSpeed !== undefined ? { fanSpeed } : {}),
          },
          actor!,
          ipAddress
        );

        const changes: string[] = [];
        if (powerOn !== undefined) changes.push(powerOn ? "Bật nguồn" : "Tắt nguồn");
        if (frequencyHz !== undefined) changes.push(`Tần số ${frequencyHz} Hz`);
        if (valvePercent !== undefined) changes.push(`Độ mở van ${valvePercent}%`);
        if (fanSpeed !== undefined) changes.push(`Tốc độ quạt ${fanSpeed}%`);
        if (pidAutoDisabled) changes.push("Tạm tắt PID Auto để giữ mức van tay");

        const detail = `${deviceCode}: ${changes.join(", ") || "Đã cập nhật"}`;
        return {
          action: { tool: toolName, label: detail, ok: true, detail },
          rawResult: {
            ok: true,
            deviceCode: updated.deviceCode,
            status: updated.status,
            controlState: updated.controlState,
            metrics: updated.metrics,
            pidAutoDisabled,
          },
        };
      }

      case "set_pid_control": {
        const snap = plantEngine.getSnapshot();
        const enabled = Boolean(args.enabled);
        const setpointTempC =
          typeof args.setpointTempC === "number"
            ? clamp(Number(args.setpointTempC.toFixed(1)), 40, 85)
            : snap.pid.setpointTempC;
        const kp =
          typeof args.kp === "number" ? clamp(args.kp, 0, 10) : snap.pid.kp;
        const ki =
          typeof args.ki === "number" ? clamp(args.ki, 0, 3) : snap.pid.ki;
        const kd =
          typeof args.kd === "number" ? clamp(args.kd, 0, 5) : snap.pid.kd;

        const pidState = await plantEngine.updatePidConfig(
          { enabled, setpointTempC, kp, ki, kd },
          actor!,
          ipAddress
        );
        const detail = `PID ${pidState.enabled ? "BẬT" : "TẮT"} • SP=${pidState.setpointTempC}°C`;
        return {
          action: { tool: toolName, label: detail, ok: true, detail },
          rawResult: { ok: true, pid: pidState },
        };
      }

      case "set_device_loto": {
        const target = String(args.deviceCode || "");
        const lotoLocked = Boolean(args.lotoLocked);
        const reason = typeof args.reason === "string" ? args.reason : undefined;
        const codes =
          target === "ALL"
            ? ["MTR-01", "PMP-01", "VLV-01", "FAN-01"]
            : [target];

        for (const code of codes) {
          await plantEngine.setDeviceLoto(code, lotoLocked, reason, actor!, ipAddress);
        }
        const detail = `${lotoLocked ? "Khóa LOTO" : "Gỡ LOTO"} ${codes.join(", ")}`;
        return {
          action: { tool: toolName, label: detail, ok: true, detail },
          rawResult: { ok: true, devices: codes, lotoLocked },
        };
      }

      case "trigger_estop": {
        const action = args.action === "RESET" ? "RESET" : "TRIGGER";
        const snap = await plantEngine.handleEStop(action, actor!, ipAddress);
        const detail =
          action === "TRIGGER"
            ? "Đã kích hoạt Dừng Khẩn Cấp E-STOP toàn Phân khu A"
            : "Đã Reset trạng thái E-STOP";
        return {
          action: { tool: toolName, label: detail, ok: true, detail },
          rawResult: { ok: true, eStopActive: snap.eStopActive },
        };
      }

      case "trigger_fault_test": {
        const faultType = String(args.faultType || "CLEAR_FAULTS") as
          | "MOTOR_JAM_OVERHEAT"
          | "TOXIC_GAS_LEAK"
          | "BEARING_DEGRADATION"
          | "CLEAR_FAULTS";
        const res = await plantEngine.injectFault(faultType, actor!, ipAddress);
        const detail =
          faultType === "CLEAR_FAULTS"
            ? "Đã xóa sự cố & khôi phục vận hành bình thường"
            : `Diễn tập ${faultType} (Interlock=${res.interlockTriggered}, ${res.interlockLatencyMs}ms)`;
        return {
          action: { tool: toolName, label: detail, ok: true, detail },
          rawResult: { ...res },
        };
      }

      case "manage_isa182_alarms": {
        const action = String(args.action || "LIST");
        if (action === "LIST") {
          const alarms = await prisma.alarmEvent.findMany({
            where: { status: { in: ["UNACK", "ACK"] } },
            orderBy: { createdAt: "desc" },
            take: 30,
          });
          const detail = `Đang có ${alarms.length} cảnh báo ISA-18.2 chưa đóng`;
          return {
            action: { tool: toolName, label: detail, ok: true, detail },
            rawResult: { ok: true, count: alarms.length, alarms },
          };
        }

        const now = new Date();
        const note =
          (typeof args.ackNote === "string" && args.ackNote.trim()) ||
          "Đã xác nhận & xử lý tự động qua Trợ lý Kỹ thuật ARIA";
        const byDevice =
          (action === "ACK_BY_DEVICE" || action === "CLEAR_BY_DEVICE") &&
          typeof args.deviceCode === "string" &&
          args.deviceCode.trim()
            ? args.deviceCode.trim()
            : undefined;

        const isClear = action === "CLEAR_ALL" || action === "CLEAR_BY_DEVICE";
        const targetStatuses = isClear ? ["UNACK", "ACK"] : ["UNACK"];

        const result = await prisma.alarmEvent.updateMany({
          where: {
            status: { in: targetStatuses },
            ...(byDevice ? { deviceCode: byDevice } : {}),
          },
          data: {
            status: isClear ? "CLEARED" : "ACK",
            acknowledgedBy: `${actor!.fullName} (${actor!.email})`,
            acknowledgedAt: now,
            ackNote: note,
            ...(isClear ? { resolvedAt: now } : {}),
          },
        });

        await appendSignedAuditLog({
          actorId: actor!.userId,
          actorEmail: actor!.email,
          actorRole: actor!.role,
          action: isClear ? "ISA182_ALARM_BULK_CLEAR" : "ISA182_ALARM_BULK_ACK",
          targetDeviceCode: byDevice || "ALL_ALARMS",
          newStateJson: JSON.stringify({
            action,
            updatedCount: result.count,
            ackNote: note,
          }),
          source: "OPERATOR_HMI",
          ipAddress,
          severity: "INFO",
        });

        await plantEngine.reloadAlarms();
        const detail = `${isClear ? "Đã đóng (CLEARED)" : "Đã xác nhận (ACK)"} ${result.count} cảnh báo ISA-18.2${byDevice ? ` (${byDevice})` : ""}`;
        return {
          action: { tool: toolName, label: detail, ok: true, detail },
          rawResult: { ok: true, action, updatedCount: result.count },
        };
      }

      case "manage_automation_rules": {
        const action = String(args.action || "LIST");
        if (action === "LIST") {
          const rules = await prisma.automationRule.findMany({
            orderBy: { createdAt: "desc" },
          });
          return {
            action: {
              tool: toolName,
              label: `Danh sách ${rules.length} luật tự động`,
              ok: true,
              detail: `Hiện có ${rules.length} luật tự động hóa.`,
            },
            rawResult: { ok: true, rules },
          };
        }

        if (action === "ENABLE_ALL" || action === "DISABLE_ALL") {
          const enabled = action === "ENABLE_ALL";
          const res = await prisma.automationRule.updateMany({
            data: { enabled },
          });
          await plantEngine.reloadRules();
          const detail = `${enabled ? "Đã bật" : "Đã tắt"} toàn bộ ${res.count} luật tự động`;
          return {
            action: { tool: toolName, label: detail, ok: true, detail },
            rawResult: { ok: true, updatedCount: res.count, enabled },
          };
        }

        if (action === "CREATE") {
          const rule = await prisma.automationRule.create({
            data: {
              name: String(args.name || `Luật ARIA (${args.sourceDeviceCode || "MTR-01"})`),
              description: "Tạo tự động bởi Trợ lý Kỹ thuật ARIA",
              sourceDeviceCode: String(args.sourceDeviceCode || "MTR-01"),
              metricKey: String(args.metricKey || "temperatureC"),
              operator: String(args.operator || ">"),
              threshold: typeof args.threshold === "number" ? args.threshold : 85,
              targetDeviceCode: String(args.targetDeviceCode || "VLV-01"),
              targetAction: String(args.targetAction || "OPEN_VALVE_100"),
              severity: String(args.severity || "CRITICAL"),
              cooldownSec:
                typeof args.cooldownSec === "number"
                  ? clamp(Math.round(args.cooldownSec), 3, 300)
                  : 15,
              createdById: actor!.userId,
            },
          });
          await appendSignedAuditLog({
            actorId: actor!.userId,
            actorEmail: actor!.email,
            actorRole: actor!.role,
            action: "AUTOMATION_RULE_CREATED",
            targetDeviceCode: rule.sourceDeviceCode,
            newStateJson: JSON.stringify(rule),
            source: "OPERATOR_HMI",
            ipAddress,
            severity: "INFO",
          });
          await plantEngine.reloadRules();
          const detail = `Tạo luật "${rule.name}" (${rule.sourceDeviceCode} ${rule.operator} ${rule.threshold} -> ${rule.targetAction})`;
          return {
            action: { tool: toolName, label: detail, ok: true, detail },
            rawResult: { ok: true, rule },
          };
        }

        const ruleName = String(args.name || "").trim();
        const found = await prisma.automationRule.findFirst({
          where: ruleName ? { name: { contains: ruleName } } : {},
          orderBy: { createdAt: "desc" },
        });
        if (!found) {
          return {
            action: {
              tool: toolName,
              label: "Không tìm thấy luật phù hợp",
              ok: false,
              detail: `Không tìm thấy luật khớp "${ruleName}".`,
            },
            rawResult: { ok: false, error: "Rule not found" },
          };
        }

        if (action === "DELETE_BY_NAME") {
          await prisma.automationRule.delete({ where: { id: found.id } });
          await plantEngine.reloadRules();
          const detail = `Đã xóa luật "${found.name}"`;
          return {
            action: { tool: toolName, label: detail, ok: true, detail },
            rawResult: { ok: true, deletedId: found.id },
          };
        }

        const nextEnabled =
          typeof args.enabled === "boolean" ? args.enabled : !found.enabled;
        await prisma.automationRule.update({
          where: { id: found.id },
          data: { enabled: nextEnabled },
        });
        await plantEngine.reloadRules();
        const detail = `${nextEnabled ? "Đã bật" : "Đã tắt"} luật "${found.name}"`;
        return {
          action: { tool: toolName, label: detail, ok: true, detail },
          rawResult: { ok: true, id: found.id, enabled: nextEnabled },
        };
      }

      case "set_ems_tariff": {
        const tariffType = args.tariffType === "PEAK" ? "PEAK" : "NORMAL";
        const energy = await plantEngine.setTariffType(
          tariffType,
          actor!,
          ipAddress
        );
        const detail =
          tariffType === "PEAK"
            ? "Biểu giá EVN: Giờ Cao điểm (3.398 đ/kWh)"
            : "Biểu giá EVN: Giờ Bình thường (1.833 đ/kWh)";
        return {
          action: { tool: toolName, label: detail, ok: true, detail },
          rawResult: { ok: true, energy },
        };
      }

      case "manage_mes_batch": {
        const action = args.action === "ABORT" ? "ABORT" : "START";
        if (action === "ABORT") {
          const aborted = await plantEngine.abortActiveBatch(actor!, ipAddress);
          const detail = aborted
            ? `Đã hủy mẻ ${aborted.batchCode}`
            : "Hiện không có mẻ sản xuất đang chạy";
          return {
            action: {
              tool: toolName,
              label: detail,
              ok: Boolean(aborted),
              detail,
            },
            rawResult: { ok: Boolean(aborted), aborted },
          };
        }

        const recipeKey = String(args.recipeKey || "MILK_PASTEURIZATION_75C");
        const volumeLiters =
          typeof args.volumeLiters === "number"
            ? clamp(Math.round(args.volumeLiters), 500, 10000)
            : undefined;
        const activeBatch = await plantEngine.startBatchRecipe(
          recipeKey,
          volumeLiters,
          actor!,
          ipAddress
        );
        const detail = `Khởi chạy mẻ ${activeBatch.lotNumber} (${activeBatch.volumeLiters}L)`;
        return {
          action: { tool: toolName, label: detail, ok: true, detail },
          rawResult: { ok: true, activeBatch },
        };
      }

      case "manage_cmms": {
        const action = String(args.action || "LIST_ORDERS");
        if (action === "LIST_ORDERS") {
          const [orders, parts] = await Promise.all([
            prisma.workOrder.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
            prisma.sparePart.findMany({ orderBy: { stockQty: "asc" } }),
          ]);
          return {
            action: {
              tool: toolName,
              label: `${orders.length} phiếu CMMS • ${parts.length} mã vật tư`,
              ok: true,
              detail: "Đã truy xuất danh sách bảo trì CMMS.",
            },
            rawResult: { ok: true, orders, parts },
          };
        }

        if (action === "CREATE_ORDER") {
          const deviceCode = String(args.deviceCode || "MTR-01");
          const title = String(args.title || `Kiểm tra bảo trì ${deviceCode}`).slice(0, 160);
          const rootCause = String(
            args.rootCause || "Tạo lệnh bảo trì từ trợ lý ARIA"
          ).slice(0, 500);
          const priority = ["LOW", "MEDIUM", "HIGH", "URGENT"].includes(
            String(args.priority)
          )
            ? String(args.priority)
            : "HIGH";
          const ticketCode = `WO-${Date.now().toString().slice(-6)}`;

          const workOrder = await prisma.workOrder.create({
            data: {
              ticketCode,
              deviceCode,
              title,
              rootCause,
              spareParts: "Kiểm tra & cân chỉnh cơ điện",
              priority,
              status: "PENDING",
              assigneeName: "KTV. Phạm Minh Tuấn",
              createdByEmail: actor!.email,
              source: "PREDICTIVE_AI",
            },
          });

          await appendSignedAuditLog({
            actorId: actor!.userId,
            actorEmail: actor!.email,
            actorRole: actor!.role,
            action: "CREATE_WORK_ORDER",
            targetDeviceCode: deviceCode,
            newStateJson: JSON.stringify({
              ticketCode,
              title,
              priority,
              source: "ARIA_ASSISTANT",
            }),
            source: "OPERATOR_HMI",
            ipAddress,
            severity: priority === "URGENT" ? "WARN" : "INFO",
          });

          const detail = `Tạo phiếu ${workOrder.ticketCode} (${deviceCode})`;
          return {
            action: { tool: toolName, label: detail, ok: true, detail },
            rawResult: { ok: true, workOrder },
          };
        }

        if (action === "COMPLETE_ALL_OPEN") {
          const openOrders = await prisma.workOrder.findMany({
            where: { status: { in: ["PENDING", "IN_PROGRESS"] } },
          });
          await prisma.workOrder.updateMany({
            where: { status: { in: ["PENDING", "IN_PROGRESS"] } },
            data: { status: "COMPLETED", completedAt: new Date() },
          });
          const detail = `Đã hoàn tất ${openOrders.length} phiếu bảo trì đang mở`;
          return {
            action: { tool: toolName, label: detail, ok: true, detail },
            rawResult: { ok: true, completedCount: openOrders.length },
          };
        }

        if (action === "UPDATE_STATUS") {
          const nextStatus = ["PENDING", "IN_PROGRESS", "COMPLETED"].includes(
            String(args.status)
          )
            ? String(args.status)
            : "COMPLETED";
          const existing = await prisma.workOrder.findFirst({
            where: args.ticketCode
              ? { ticketCode: String(args.ticketCode).trim() }
              : { status: { in: ["PENDING", "IN_PROGRESS"] } },
            orderBy: { createdAt: "desc" },
          });
          if (!existing) {
            return {
              action: {
                tool: toolName,
                label: "Không có phiếu bảo trì phù hợp",
                ok: false,
                detail: "Không tìm thấy phiếu bảo trì để cập nhật.",
              },
              rawResult: { ok: false, error: "WorkOrder not found" },
            };
          }
          const updated = await prisma.workOrder.update({
            where: { id: existing.id },
            data: {
              status: nextStatus,
              ...(nextStatus === "COMPLETED" ? { completedAt: new Date() } : {}),
            },
          });
          const detail = `Phiếu ${updated.ticketCode} -> ${nextStatus}`;
          return {
            action: { tool: toolName, label: detail, ok: true, detail },
            rawResult: { ok: true, workOrder: updated },
          };
        }

        const sku = String(args.sku || "").trim();
        const deltaQty = clamp(Math.round(Number(args.deltaQty || 5)), 1, 500);
        const part = await prisma.sparePart.findFirst({
          where: sku ? { sku } : {},
          orderBy: { stockQty: "asc" },
        });
        if (!part) {
          return {
            action: {
              tool: toolName,
              label: "Không tìm thấy mã phụ tùng",
              ok: false,
              detail: `Không tìm thấy phụ tùng ${sku || "phù hợp"}.`,
            },
            rawResult: { ok: false, error: "Part not found" },
          };
        }
        const updatedPart = await prisma.sparePart.update({
          where: { id: part.id },
          data: { stockQty: { increment: deltaQty } },
        });
        const detail = `Nhập kho +${deltaQty} ${updatedPart.unit} ${updatedPart.sku} (Tồn: ${updatedPart.stockQty})`;
        return {
          action: { tool: toolName, label: detail, ok: true, detail },
          rawResult: { ok: true, part: updatedPart },
        };
      }

      case "mint_qcvn_block": {
        const snap = plantEngine.getSnapshot();
        const ww = snap.devices.find((d) => d.deviceCode === "ENV-WW");
        const pm = snap.devices.find((d) => d.deviceCode === "ENV-PM25");
        const gas = snap.devices.find((d) => d.deviceCode === "ENV-GAS");
        const ph = ww?.metrics.phLevel ?? 7.12;
        const pm25 = pm?.metrics.pm25UgM3 ?? 24.5;
        const co = gas?.metrics.coPpm ?? 8.2;
        const nh3 = gas?.metrics.nh3Ppm ?? 4.1;
        const compliant =
          ph >= QCVN_THRESHOLDS.phMin &&
          ph <= QCVN_THRESHOLDS.phMax &&
          pm25 <= QCVN_THRESHOLDS.pm25Max &&
          co <= QCVN_THRESHOLDS.coMax &&
          nh3 <= QCVN_THRESHOLDS.nh3Max;

        const block = await mintBlockchainBlock({
          blockType: "QCVN_ENV",
          refId: `ENV-${Date.now()}`,
          refCode: "QCVN40-VSIP02",
          payload: {
            station: "Trạm Quan trắc Nước thải & HSE VSIP-02",
            standard: "QCVN 40:2011/BTNMT (Cột A)",
            phLevel: ph,
            wastewaterFlowLpm: ww?.metrics.wastewaterFlowLpm ?? 52,
            pm25UgM3: pm25,
            coPpm: co,
            nh3Ppm: nh3,
            qcvnCompliant: compliant,
            ...(typeof args.note === "string" && args.note.trim()
              ? { note: args.note.trim() }
              : {}),
          },
          carbonKgPerBatch: snap.energy.co2EmissionsKg,
        });
        const detail = `Đã ghi nhận Khối #${block.blockNumber} QCVN 40`;
        return {
          action: { tool: toolName, label: detail, ok: true, detail },
          rawResult: {
            ok: true,
            blockNumber: block.blockNumber,
            blockHash: block.blockHash,
          },
        };
      }

      case "test_blockchain_integrity": {
        const action = String(args.action || "VERIFY");
        const current = await verifyBlockchain();
        if (action === "VERIFY") {
          const detail = current.valid
            ? `Chuỗi khối hợp lệ (${current.validBlocks}/${current.totalBlocks} Block)`
            : `Phát hiện sai lệch tại Block #${current.tamperedBlockNumber}`;
          return {
            action: { tool: toolName, label: detail, ok: current.valid, detail },
            rawResult: { ok: true, chain: current },
          };
        }

        if (action === "TAMPER_LATEST") {
          const target = current.blocks.find((b) => b.blockNumber > 0);
          if (!target) {
            return {
              action: {
                tool: toolName,
                label: "Chưa có Block dữ liệu",
                ok: false,
                detail: "Không có Block > 0 để giả lập.",
              },
              rawResult: { ok: false, error: "No block > 0" },
            };
          }
          const res = await simulateTamper(target.id);
          const detail = `Đã giả lập sửa trộm Block #${target.blockNumber} — Chuỗi báo sai lệch`;
          return {
            action: { tool: toolName, label: detail, ok: true, detail },
            rawResult: { ok: true, valid: res.valid, tamperedBlockNumber: res.tamperedBlockNumber },
          };
        }

        const tampered = current.blocks.filter((b) => !b.isIntact);
        for (const blk of tampered) {
          await restoreTamperedBlock(blk.id);
        }
        const restored = await verifyBlockchain();
        const detail = `Đã khôi phục ${tampered.length} Block — Chuỗi khối toàn vẹn (${restored.validBlocks}/${restored.totalBlocks})`;
        return {
          action: { tool: toolName, label: detail, ok: restored.valid, detail },
          rawResult: { ok: true, valid: restored.valid, restoredCount: tampered.length },
        };
      }

      case "trigger_vision_event": {
        const cameraCode = args.cameraCode === "CAM-02" ? "CAM-02" : "CAM-01";
        const eventType = String(
          args.eventType || (cameraCode === "CAM-01" ? "PPE_VIOLATION" : "QC_REJECT")
        );
        const isAlert = eventType === "PPE_VIOLATION" || eventType === "QC_REJECT";
        const defaultLabel =
          eventType === "PPE_VIOLATION"
            ? "Phát hiện công nhân thiếu mũ bảo hộ trong vùng Bồn áp suất"
            : eventType === "PPE_COMPLIANT"
            ? "Công nhân trang bị đầy đủ Mũ bảo hộ & Áo phản quang chuẩn PPE"
            : eventType === "QC_REJECT"
            ? "Phát hiện chai đóng nắp lệch / móp thân trên băng chuyền"
            : "100% chai thành phẩm đóng nắp chuẩn & thẳng hàng";

        const label =
          (typeof args.label === "string" && args.label.trim()) || defaultLabel;
        const actionTaken = isAlert
          ? cameraCode === "CAM-01"
            ? "Cảnh báo HSE tại chỗ & khóa cảnh báo vùng LOTO"
            : "Kích hoạt tay gạt khí nén loại bỏ chai lỗi"
          : "Đạt chuẩn kiểm định Thị giác AI — Tiếp tục vận hành";

        const event = await prisma.visionEvent.create({
          data: {
            cameraCode,
            cameraName:
              cameraCode === "CAM-01"
                ? "CAM-01 (An toàn Lao động PPE & LOTO)"
                : "CAM-02 (Kiểm định Chất lượng Đóng gói QC)",
            eventType,
            label,
            confidence: isAlert ? 96.4 : 98.7,
            actionTaken,
            severity: isAlert ? "WARN" : "INFO",
          },
        });
        await appendSignedAuditLog({
          actorId: actor!.userId,
          actorEmail: actor!.email,
          actorRole: actor!.role,
          action: `AI_VISION_${eventType}`,
          targetDeviceCode: cameraCode,
          newStateJson: JSON.stringify({ label, actionTaken }),
          source: "AI_VISION_EDGE",
          ipAddress,
          severity: isAlert ? "WARN" : "INFO",
        });

        const detail = `${cameraCode}: ${eventType}`;
        return {
          action: { tool: toolName, label: detail, ok: true, detail },
          rawResult: { ok: true, event },
        };
      }

      case "sign_shift_handover": {
        const snap = plantEngine.getSnapshot();
        const currentShift = getCurrentShiftInfo();
        const eightHoursAgo = new Date(Date.now() - 8 * 3600 * 1000);
        const batchesCompleted = await prisma.batchOrder.count({
          where: {
            status: "COMPLETED",
            completedAt: { gte: eightHoursAgo },
          },
        });
        const lotoDevicesCount = snap.devices.filter((d) => d.lotoLocked).length;
        const nextEngineerName =
          (typeof args.nextEngineerName === "string" &&
            args.nextEngineerName.trim()) ||
          "Kỹ sư trực ca kế tiếp";
        const handoverNotes =
          (typeof args.handoverNotes === "string" && args.handoverNotes.trim()) ||
          "Hệ thống vận hành ổn định, bàn giao đầy đủ thông số ca trực.";
        const safetyChecklist = Array.isArray(args.safetyChecklist)
          ? args.safetyChecklist.map(String)
          : ["Kiểm tra E-STOP sẵn sàng", "Kiểm tra áp suất & nhiệt độ ổn định"];

        const handover = await prisma.shiftHandover.create({
          data: {
            shiftCode: currentShift.shiftCode,
            shiftName: currentShift.shiftName,
            supervisorEmail: actor!.email,
            supervisorName: actor!.fullName,
            nextEngineerName,
            totalKwh: snap.energy.cumulativeKwh,
            batchesCompleted,
            activeAlarmsCount: snap.activeAlarms.length,
            lotoDevicesCount,
            handoverNotes,
            safetyChecklist: JSON.stringify(safetyChecklist),
          },
        });

        await appendSignedAuditLog({
          actorId: actor!.userId,
          actorEmail: actor!.email,
          actorRole: actor!.role,
          action: "SHIFT_HANDOVER_SIGNED",
          targetDeviceCode: currentShift.shiftCode,
          newStateJson: JSON.stringify({
            shiftName: currentShift.shiftName,
            nextEngineerName,
            totalKwh: handover.totalKwh,
          }),
          source: "OPERATOR_HMI",
          ipAddress,
          severity: "INFO",
        });

        const detail = `Đã ký Bàn giao ${currentShift.shiftName} -> ${nextEngineerName}`;
        return {
          action: { tool: toolName, label: detail, ok: true, detail },
          rawResult: { ok: true, handover },
        };
      }

      case "verify_audit_ledger": {
        const report = await verifyLedgerIntegrity();
        const detail = report.valid
          ? `Sổ cái SHA-256 toàn vẹn (${report.envChain.validCount}/${report.envChain.total} QCVN, ${report.auditChain.validCount}/${report.auditChain.total} Audit)`
          : "Phát hiện sai lệch trong chuỗi băm Sổ cái SHA-256";
        return {
          action: { tool: toolName, label: detail, ok: report.valid, detail },
          rawResult: { ok: true, report },
        };
      }

      case "run_what_if_simulation": {
        const sim = await plantEngine.runWhatIfSimulation({
          productionLoadPct: clamp(
            Number(args.productionLoadPct ?? 115),
            50,
            150
          ),
          ambientTempC: clamp(Number(args.ambientTempC ?? 36), 15, 50),
          usePidAuto:
            typeof args.usePidAuto === "boolean" ? args.usePidAuto : true,
          tariffType: args.tariffType === "PEAK" ? "PEAK" : "NORMAL",
          ...(typeof args.valveOverridePct === "number"
            ? { valveOverridePct: clamp(args.valveOverridePct, 0, 100) }
            : {}),
        });
        const detail = `Mô phỏng What-If: Đỉnh nhiệt ${sim.peakMotorTempC}°C • Chi phí phát sinh ${sim.additionalCostVnd.toLocaleString("vi-VN")} đ`;
        return {
          action: { tool: toolName, label: detail, ok: true, detail },
          rawResult: {
            ok: true,
            peakMotorTempC: sim.peakMotorTempC,
            interlockRiskPct: sim.interlockRiskPct,
            wouldTripInterlock: sim.wouldTripInterlock,
            additionalEnergyKwh: sim.additionalEnergyKwh,
            additionalCostVnd: sim.additionalCostVnd,
            recommendations: sim.recommendations,
          },
        };
      }

      default:
        return {
          action: {
            tool: toolName,
            label: `Lệnh không hỗ trợ (${toolName})`,
            ok: false,
            detail: "Công cụ không tồn tại.",
          },
          rawResult: { ok: false, error: "Unsupported tool" },
        };
    }
  } catch (err) {
    const cleanMsg =
      err instanceof Error
        ? err.message.replace(/^(BAD_REQUEST|NOT_FOUND|FORBIDDEN):\s*/i, "")
        : "Lỗi thực thi lệnh điều khiển.";
    return {
      action: {
        tool: toolName,
        label: `Không thể thực hiện (${toolName})`,
        ok: false,
        detail: cleanMsg,
      },
      rawResult: { ok: false, error: cleanMsg },
    };
  }
}

async function buildLivePlantContext(): Promise<string> {
  await plantEngine.ensureInitialized();
  const snap = plantEngine.getSnapshot();
  const [
    blockCount,
    latestVision,
    unackedAlarmsCount,
    openWorkOrdersCount,
    rulesCount,
    lowStockPartsCount,
  ] = await Promise.all([
    prisma.blockchainBlock.count(),
    prisma.visionEvent.findMany({ orderBy: { createdAt: "desc" }, take: 3 }),
    prisma.alarmEvent.count({ where: { status: "UNACK" } }),
    prisma.workOrder.count({
      where: { status: { in: ["PENDING", "IN_PROGRESS"] } },
    }),
    prisma.automationRule.count({ where: { enabled: true } }),
    prisma.sparePart.count({ where: { stockQty: { lte: 3 } } }),
  ]);

  const motor = snap.devices.find((d) => d.deviceCode === "MTR-01");
  const pump = snap.devices.find((d) => d.deviceCode === "PMP-01");
  const valve = snap.devices.find((d) => d.deviceCode === "VLV-01");
  const fan = snap.devices.find((d) => d.deviceCode === "FAN-01");
  const cold = snap.devices.find((d) => d.deviceCode === "ENV-COLD");
  const gas = snap.devices.find((d) => d.deviceCode === "ENV-GAS");
  const ww = snap.devices.find((d) => d.deviceCode === "ENV-WW");

  return JSON.stringify({
    plant: "Nhà máy Thực phẩm & Đồ uống VSIP-02 (KCN VSIP Bình Dương)",
    timestamp: snap.timestamp,
    eStopActive: snap.eStopActive,
    shiftAvailabilityPct: snap.shiftAvailabilityPct,
    pid: snap.pid,
    motor: {
      status: motor?.status,
      lotoLocked: motor?.lotoLocked,
      frequencyHz: motor?.controlState.frequencyHz,
      tempC: motor?.metrics.temperatureC,
      rpm: motor?.metrics.rpm,
      vibrationMmS: motor?.metrics.vibrationMmS,
      currentAmp: motor?.metrics.currentAmp,
    },
    pump: {
      status: pump?.status,
      lotoLocked: pump?.lotoLocked,
      pressureBar: pump?.metrics.pressureBar,
      flowLpm: pump?.metrics.flowRateLpm,
      tankLevelPct: pump?.metrics.tankLevelPct,
    },
    valve: {
      status: valve?.status,
      lotoLocked: valve?.lotoLocked,
      valveOpenPct: valve?.metrics.valveOpenPct,
    },
    fan: {
      status: fan?.status,
      lotoLocked: fan?.lotoLocked,
      fanSpeed: fan?.controlState.fanSpeed,
    },
    coldRoomTempC: cold?.metrics.temperatureC,
    gas: { coPpm: gas?.metrics.coPpm, nh3Ppm: gas?.metrics.nh3Ppm },
    wastewaterPh: ww?.metrics.phLevel,
    energy: snap.energy,
    unackedAlarmsCount,
    activeAlarmsSummary: snap.activeAlarms.slice(0, 8).map((a) => ({
      id: a.id,
      deviceCode: a.deviceCode,
      severity: a.severity,
      status: a.status,
      message: a.message,
    })),
    activeRulesCount: rulesCount,
    openWorkOrdersCount,
    lowStockPartsCount,
    activeBatch: snap.activeBatch?.lotNumber || null,
    blockchainBlocks: blockCount,
    recentVisionEvents: latestVision.map(
      (v) => `${v.cameraCode}: ${v.label} (${v.confidence}%)`
    ),
  });
}

function buildLocalVietnameseResponse(question: string, ctxJson: string): string {
  const ctx = JSON.parse(ctxJson) as {
    eStopActive: boolean;
    shiftAvailabilityPct: number;
    pid: { enabled: boolean; setpointTempC: number; outputCvPct: number };
    motor: { status?: string; lotoLocked?: boolean; tempC?: number; rpm?: number; vibrationMmS?: number; currentAmp?: number };
    pump: { pressureBar?: number; flowLpm?: number; tankLevelPct?: number };
    valve?: { valveOpenPct?: number };
    coldRoomTempC?: number;
    gas: { coPpm?: number; nh3Ppm?: number };
    wastewaterPh?: number;
    energy: { totalKw: number; cumulativeKwh: number; powerFactor: number; tariffType: string; estimatedCostVnd: number; co2EmissionsKg: number };
    unackedAlarmsCount: number;
    activeBatch: string | null;
    blockchainBlocks: number;
  };

  const q = question.toLowerCase().trim();

  if (
    /^(xin\s*)?(chào|hello|hi|hey|alo)\b/.test(q) ||
    q.includes("bạn là ai") ||
    q.includes("mình cần giúp") ||
    q.includes("cảm ơn") ||
    q.includes("làm được gì")
  ) {
    if (q.includes("cảm ơn")) {
      return "Rất vui được hỗ trợ Kỹ sư! Nếu cần điều khiển thiết bị hoặc kiểm tra thông số nhà máy VSIP-02, bạn cứ nhắn tôi nhé.";
    }
    return "Chào bạn! Tôi là **ARIA** — Trợ lý Kỹ thuật của hệ thống **NEXUS SCADA** tại Nhà máy Thực phẩm & Đồ uống **VSIP-02**. Tôi có thể trực tiếp điều khiển toàn bộ web từ máy móc OT, PID, LOTO, cảnh báo ISA-18.2, luật tự động, bảo trì CMMS, bàn giao ca, MES, EVN đến Blockchain & giao diện.";
  }

  const domainKeywords = [
    "nhiệt",
    "mtr",
    "động cơ",
    "bơm",
    "pmp",
    "van",
    "vlv",
    "quạt",
    "fan",
    "pid",
    "loto",
    "estop",
    "e-stop",
    "điện",
    "năng lượng",
    "ems",
    "evn",
    "co2",
    "oee",
    "biên bản",
    "báo cáo",
    "sự cố",
    "qcvn",
    "ph",
    "nước thải",
    "kho lạnh",
    "khí",
    "co",
    "nh3",
    "cảnh báo",
    "alarm",
    "isa",
    "luật",
    "rule",
    "blockchain",
    "khối",
    "qr",
    "vision",
    "camera",
    "ppe",
    "qc",
    "mes",
    "lô",
    "haccp",
    "cmms",
    "bảo trì",
    "phụ tùng",
    "phiếu",
    "bàn giao",
    "ca trực",
    "uns",
    "edge",
    "esp32",
    "plc",
    "nhà máy",
    "vsip",
    "scada",
    "trạng thái",
    "thông số",
    "kiểm tra",
    "hướng dẫn",
    "web",
    "hệ thống",
    "dây chuyền",
    "cảm biến",
    "telemetry",
    "áp suất",
    "lưu lượng",
    "rung",
  ];

  const isPlantRelated = domainKeywords.some((kw) => q.includes(kw));
  if (!isPlantRelated) {
    return "Xin lỗi, tôi là **ARIA** — Trợ lý Kỹ thuật chuyên trách vận hành **Nhà máy VSIP-02** và nền tảng **NEXUS SCADA**, nên không thể trả lời các nội dung ngoài phạm vi này. Bạn cần tôi kiểm tra hay điều chỉnh phần nào trên hệ thống không?";
  }

  if (q.includes("nhiệt") || q.includes("mtr-01") || q.includes("động cơ")) {
    const temp = ctx.motor.tempC ?? 62;
    const vib = ctx.motor.vibrationMmS ?? 2.2;
    const valve = ctx.valve?.valveOpenPct ?? 35;
    return [
      `### Chẩn đoán Nhiệt & Cơ khí Động cơ MTR-01 (VSIP-02)`,
      `- **Thông số hiện tại:** Nhiệt độ **${temp}°C**, Tốc độ **${ctx.motor.rpm ?? 0} RPM**, Dòng điện **${ctx.motor.currentAmp ?? 0} A**, Độ rung **${vib} mm/s**, Van làm mát đang mở **${valve}%**.`,
      temp >= 85
        ? `- **Nguyên nhân gốc rễ:** Nhiệt độ vượt ngưỡng cảnh báo (${temp}°C ≥ 85°C) do tải biến tần cao hoặc độ mở van giải nhiệt VLV-01 chưa đủ (${valve}%), có nguy cơ kẹt cơ khí/mòn vòng bi.`
        : `- **Đánh giá:** Nhiệt độ đang ở vùng an toàn (${temp}°C < 85°C). Độ rung ${vib} mm/s đạt chuẩn ISO 10816 Zone A/B.`,
      `- **Khuyến nghị hành động:** ${ctx.pid.enabled ? `Vòng kín PID Auto đang hoạt động (SP=${ctx.pid.setpointTempC}°C, CV=${ctx.pid.outputCvPct}%).` : `Khuyến nghị bật **Vòng kín PID Auto** (SP = 60°C) hoặc tăng Van VLV-01 lên ≥ 65% để hạ nhiệt nhanh.`}`,
    ].join("\n");
  }

  if (q.includes("điện") || q.includes("tiết kiệm") || q.includes("năng lượng") || q.includes("ems")) {
    return [
      `### Tối ưu Năng lượng & Carbon Ca trực VSIP-02`,
      `- **Tổng tải tức thời:** **${ctx.energy.totalKw} kW** | Điện lũy kế: **${ctx.energy.cumulativeKwh} kWh** | Phát thải: **${ctx.energy.co2EmissionsKg} kg CO₂**.`,
      `- **Hệ số công suất Cos φ:** **${ctx.energy.powerFactor}** (${ctx.energy.powerFactor >= 0.9 ? "Đạt chuẩn EVN ≥ 0.90" : "CẢNH BÁO < 0.90, nguy cơ phạt phản kháng"}) • Biểu giá hiện tại: **${ctx.energy.tariffType}** (${ctx.energy.estimatedCostVnd.toLocaleString("vi-VN")} đ).`,
      `- **Giải pháp tiết kiệm:** Dời lịch chạy mẻ UHT/CIP công suất lớn ra ngoài khung giờ cao điểm (3.398 đ/kWh) và giữ biến tần MTR-01 ở dải hiệu suất tối ưu 38–46 Hz để giảm ~14% chi phí điện năng.`,
    ].join("\n");
  }

  return [
    `### Tổng quan Trạng thái Nhà máy Thực phẩm & Đồ uống VSIP-02`,
    `- **Vận hành Phân khu A:** MTR-01 **${ctx.motor.status}** (${ctx.motor.tempC}°C, ${ctx.motor.rpm} RPM, rung ${ctx.motor.vibrationMmS} mm/s) • Bồn thanh trùng **${ctx.pump.tankLevelPct}%** (${ctx.pump.pressureBar} Bar) • Van giải nhiệt **${ctx.valve?.valveOpenPct ?? 35}%**.`,
    `- **Môi trường & Kho lạnh (Zone B):** Kho lạnh **${ctx.coldRoomTempC}°C**, Nước thải pH **${ctx.wastewaterPh}**, Khí CO **${ctx.gas.coPpm} ppm**, NH3 **${ctx.gas.nh3Ppm} ppm**.`,
    `- **Cảnh báo ISA-18.2 chưa xác nhận:** **${ctx.unackedAlarmsCount}** • Tổng tải **${ctx.energy.totalKw} kW** • Blockchain **${ctx.blockchainBlocks} Block**.`,
  ].join("\n");
}

function buildSystemPrompt(ctxJson: string, actor?: SessionPayload): string {
  return [
    "Bạn là ARIA — Trợ lý Kỹ sư Trưởng Tự động hóa & Điều hành Toàn bộ Nền tảng NEXUS SCADA tại Nhà máy Thực phẩm & Đồ uống VSIP-02 (KCN VSIP Bình Dương).",
    actor
      ? `Người đang thao tác: ${actor.fullName} (Vai trò: ${actor.role}, Bộ phận: ${actor.department}).`
      : "",
    "",
    "PHÂN LOẠI & QUY TẮC CHỌN CÔNG CỤ BẮT BUỘC:",
    "1. **Thực thi lệnh điều khiển trực tiếp (ƯU TIÊN CAO NHẤT):** Bất cứ khi nào người dùng ra lệnh thao tác trên web hoặc nhà máy, BẮT BUỘC chọn ĐÚNG công cụ tương ứng để thực hiện thật:",
    "   - Cảnh báo ISA / ISA-18.2 (xác nhận, ACK, xóa/đóng hết cảnh báo, xem danh sách cảnh báo): DÙNG `manage_isa182_alarms` (TUYỆT ĐỐI KHÔNG ĐƯỢC dùng `mint_qcvn_block` cho cảnh báo ISA!). Nếu người dùng bảo 'xác nhận hết cảnh báo ISA' -> dùng `action: \"ACK_ALL\"`; nếu bảo 'xóa / xử lý / đóng sạch cảnh báo ISA' -> dùng `action: \"CLEAR_ALL\"`.",
    "   - Thiết bị Phân khu A (MTR-01, PMP-01, VLV-01, FAN-01): DÙNG `control_device`.",
    "   - Vòng kín PID Auto: DÙNG `set_pid_control`.",
    "   - Khóa/mở khóa bảo trì LOTO: DÙNG `set_device_loto`.",
    "   - Dừng khẩn cấp E-STOP / Diễn tập sự cố FAT/SAT: DÙNG `trigger_estop` hoặc `trigger_fault_test`.",
    "   - Luật tự động hóa (tạo/bật/tắt/xóa luật): DÙNG `manage_automation_rules`.",
    "   - Biểu giá điện EVN (cao điểm/bình thường): DÙNG `set_ems_tariff`.",
    "   - Mẻ sản xuất MES (chạy/hủy): DÙNG `manage_mes_batch`.",
    "   - Phiếu bảo trì CMMS & tồn kho phụ tùng: DÙNG `manage_cmms`.",
    "   - Chuỗi khối QCVN 40 (CHỈ khi được yêu cầu ghi nhận khối QCVN / Blockchain): DÙNG `mint_qcvn_block` hoặc `test_blockchain_integrity`.",
    "   - Camera Giám sát Thị giác AI (CAM-01/CAM-02): DÙNG `trigger_vision_event`.",
    "   - Ký bàn giao ca trực: DÙNG `sign_shift_handover`.",
    "   - Kiểm định Sổ cái SHA-256 / Mô phỏng What-If: DÙNG `verify_audit_ledger` / `run_what_if_simulation`.",
    "   - Chuyển trang web, bật/tắt Wallboard, mở hộp thoại Bàn giao ca/Chẩn đoán, bật/tắt còi: DÙNG `control_ui`.",
    "   - Nếu yêu cầu gồm nhiều bước, gọi đồng thời tất cả các tool cần thiết.",
    "2. **Giao tiếp thông thường** (chào hỏi, cảm ơn, hỏi 'bạn là ai'): Trả lời thân thiện, tự nhiên, NGẮN GỌN 2-3 câu Tiếng Việt.",
    "3. **Hỏi đáp thông tin Nhà máy VSIP-02 & Web NEXUS SCADA:** Trả lời chính xác theo JSON Telemetry thời gian thực, trình bày gọn đẹp bằng tiêu đề ngắn (###), gạch đầu dòng (- ) và **in đậm** thông số chính (KHÔNG dùng đường kẻ ---).",
    "4. **Chủ đề KHÔNG liên quan** (nấu ăn gia đình, du lịch, giải trí, thể thao, thơ ca/truyện, chứng khoán, lập trình/bài tập chung ngoài SCADA, chính trị, đời sống...): TỪ CHỐI LỊCH SỰ trong 2 câu ngắn gọn.",
    "5. KHÔNG BAO GIỜ tự nhận là Gemini, Google hay tiết lộ tên model/hàm nội bộ.",
    `Dữ liệu Telemetry thời gian thực hiện tại (JSON): ${ctxJson}`,
  ]
    .filter(Boolean)
    .join("\n");
}

async function tryExecuteOfflineCommand(
  message: string,
  actor: SessionPayload | undefined,
  ipAddress: string
): Promise<{
  answer: string;
  executedActions: ExecutedAction[];
  pendingConfirmations: PendingAriaConfirmation[];
  uiActions: UiAction[];
} | null> {
  const q = message.toLowerCase();
  const calls: Array<{ name: string; args: Record<string, unknown> }> = [];

  if (/cảnh báo.*isa|isa.*cảnh báo|xác nhận.*cảnh báo|ack.*alarm|clear.*alarm|đóng.*cảnh báo/i.test(q)) {
    const isClear = /xóa|đóng|clear|hết sạch|dọn/i.test(q);
    calls.push({
      name: "manage_isa182_alarms",
      args: { action: isClear ? "CLEAR_ALL" : "ACK_ALL" },
    });
  } else if (/van.*100%|hết công suất|mở van.*(\d+)/i.test(q)) {
    const m = q.match(/(\d+)\s*%/);
    const pct = /hết công suất/i.test(q) ? 100 : m ? Number(m[1]) : 100;
    calls.push({
      name: "control_device",
      args: { deviceCode: "VLV-01", valvePercent: pct, powerOn: pct > 0 },
    });
  } else if (/tần số|biến tần|mtr-01/i.test(q) && /(\d+)\s*hz/i.test(q)) {
    const m = q.match(/(\d+)\s*hz/i);
    calls.push({
      name: "control_device",
      args: { deviceCode: "MTR-01", frequencyHz: Number(m![1]) },
    });
  } else if (/\bpid\b/i.test(q) && /(bật|mở|tắt|kích hoạt)/i.test(q)) {
    const enabled = !/tắt/i.test(q);
    const spMatch = q.match(/(\d{2})\s*(độ|°c)/i);
    calls.push({
      name: "set_pid_control",
      args: {
        enabled,
        ...(spMatch ? { setpointTempC: Number(spMatch[1]) } : {}),
      },
    });
  } else if (/cao điểm|bình thường|biểu giá|evn/i.test(q) && /(chuyển|đổi|đưa|sang|về)/i.test(q)) {
    calls.push({
      name: "set_ems_tariff",
      args: { tariffType: /cao điểm/i.test(q) ? "PEAK" : "NORMAL" },
    });
  } else if (/(chuyển|mở|vào).*trang/i.test(q)) {
    let nav: string | undefined;
    if (/môi trường|qcvn|pm2\.5|khí thải/i.test(q)) nav = "/environment";
    else if (/cảnh báo|isa|luật/i.test(q)) nav = "/rules";
    else if (/chuỗi khối|blockchain|qr/i.test(q)) nav = "/blockchain";
    else if (/bảo trì|cmms|phiếu/i.test(q)) nav = "/cmms";
    else if (/điện|năng lượng|ems/i.test(q)) nav = "/ems";
    else if (/mes|sản xuất|haccp/i.test(q)) nav = "/mes";
    else if (/vision|camera|thị giác/i.test(q)) nav = "/vision";
    else if (/audit|nhật ký|esg/i.test(q)) nav = "/audit";
    else if (/edge|uns|phần cứng/i.test(q)) nav = "/hardware";
    else if (/oee|telemetry/i.test(q)) nav = "/analytics";
    else if (/scada|p&id/i.test(q)) nav = "/scada";
    if (nav) {
      calls.push({ name: "control_ui", args: { navigateTo: nav } });
    }
  }

  if (calls.length === 0) return null;

  const executedActions: ExecutedAction[] = [];
  const pendingConfirmations: PendingAriaConfirmation[] = [];
  const uiActions: UiAction[] = [];
  for (let i = 0; i < calls.length; i++) {
    const c = calls[i]!;
    const res = await executeAriaTool(
      {
        id: `offline-${i}`,
        type: "function",
        function: { name: c.name, arguments: JSON.stringify(c.args) },
      },
      actor,
      ipAddress
    );
    executedActions.push(res.action);
    if (res.pendingConfirmation) pendingConfirmations.push(res.pendingConfirmation);
    if (res.uiAction) uiActions.push(res.uiAction);
  }

  return {
    answer: executedActions
      .map((a) => `- **${a.ok ? "Đã thực thi" : "Cần xác nhận / Từ chối"}:** ${a.detail}`)
      .join("\n"),
    executedActions,
    pendingConfirmations,
    uiActions,
  };
}

export async function askIndustrialCopilot(params: {
  message: string;
  apiKey?: string;
  previousInteractionId?: string;
  confirmedAction?: { tool: string; args: Record<string, unknown> };
  history?: ChatTurn[];
  actor?: SessionPayload;
  ipAddress?: string;
}): Promise<CopilotReply> {
  const ip = params.ipAddress || "127.0.0.1";

  if (params.confirmedAction) {
    const res = await executeAriaTool(
      {
        id: `confirmed-${Date.now()}`,
        type: "function",
        function: {
          name: params.confirmedAction.tool,
          arguments: JSON.stringify(params.confirmedAction.args),
        },
      },
      params.actor,
      ip,
      true
    );
    return {
      answer: res.action.ok
        ? `Đã thực thi theo xác nhận của bạn: **${res.action.detail}**`
        : `Không thể thực thi: ${res.action.detail}`,
      engine: "ARIA_LIVE_LLM",
      generatedAt: new Date().toISOString(),
      executedActions: [res.action],
      ...(res.uiAction ? { uiActions: [res.uiAction] } : {}),
    };
  }

  const initialCtxJson = await buildLivePlantContext();
  const key =
    params.apiKey?.trim() ||
    process.env.AI_API_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim();

  if (key) {
    try {
      const baseUrl = normalizeAiBaseUrl(process.env.AI_BASE_URL);
      const model = await resolveBestModelId(baseUrl, key);

      const recentHistory = (params.history ?? []).slice(-6).map((t) => ({
        role: t.role,
        content: t.content,
      }));

      const executedActions: ExecutedAction[] = [];
      const pendingConfirmations: PendingAriaConfirmation[] = [];
      const uiActions: UiAction[] = [];
      const convoMessages: Array<Record<string, unknown>> = [
        ...recentHistory,
        { role: "user", content: params.message },
      ];

      let latestCtxJson = initialCtxJson;

      for (let round = 0; round < 3; round++) {
        const allowTools = round < 2;
        const res = await requestJsonIpv4<{
          choices?: Array<{
            message?: {
              role?: string;
              content?: unknown;
              tool_calls?: OpenAiToolCall[];
            };
          }>;
        }>(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            temperature: round === 0 ? 0.25 : 0.2,
            max_tokens: 900,
            ...(allowTools ? { tools: ARIA_TOOLS, tool_choice: "auto" } : {}),
            messages: [
              {
                role: "system",
                content: buildSystemPrompt(latestCtxJson, params.actor),
              },
              ...convoMessages,
            ],
          }),
          timeoutMs: 25_000,
        });

        if (!res.ok || !res.data) {
          console.warn("[ARIA_LLM_HTTP_ERROR]", res.status, res.rawText.slice(0, 200));
          break;
        }

        const json = res.data;

        const assistantMsg = json.choices?.[0]?.message;
        const toolCalls = assistantMsg?.tool_calls;

        if (toolCalls && toolCalls.length > 0 && allowTools) {
          const toolMessages: Array<Record<string, unknown>> = [];

          for (const tc of toolCalls) {
            const outcome = await executeAriaTool(tc, params.actor, ip);
            executedActions.push(outcome.action);
            if (outcome.pendingConfirmation) {
              pendingConfirmations.push(outcome.pendingConfirmation);
            }
            if (outcome.uiAction) {
              uiActions.push(outcome.uiAction);
            }
            toolMessages.push({
              role: "tool",
              tool_call_id: tc.id,
              content: JSON.stringify(outcome.rawResult),
            });
          }

          convoMessages.push({
            role: "assistant",
            content: extractChatContent(assistantMsg?.content) || "",
            tool_calls: toolCalls,
          });
          convoMessages.push(...toolMessages);
          latestCtxJson = await buildLivePlantContext();
          continue;
        }

        const answer = extractChatContent(assistantMsg?.content);
        if (answer) {
          return {
            answer,
            engine: "ARIA_LIVE_LLM",
            model,
            generatedAt: new Date().toISOString(),
            ...(executedActions.length > 0 ? { executedActions } : {}),
            ...(pendingConfirmations.length > 0 ? { pendingConfirmations } : {}),
            ...(uiActions.length > 0 ? { uiActions } : {}),
          };
        }
        break;
      }

      if (executedActions.length > 0 || pendingConfirmations.length > 0) {
        const fallbackSummary = executedActions
          .map((a) => `- **${a.ok ? "Đã thực thi" : "Chờ xác nhận / Từ chối"}:** ${a.detail}`)
          .join("\n");
        return {
          answer: fallbackSummary,
          engine: "ARIA_LIVE_LLM",
          model,
          generatedAt: new Date().toISOString(),
          executedActions,
          ...(pendingConfirmations.length > 0 ? { pendingConfirmations } : {}),
          ...(uiActions.length > 0 ? { uiActions } : {}),
        };
      }
    } catch (err) {
      console.warn("[ARIA_LLM_FALLBACK]", err instanceof Error ? err.message : err);
    }
  }

  const offlineExec = await tryExecuteOfflineCommand(
    params.message,
    params.actor,
    ip
  );
  if (offlineExec) {
    return {
      answer: offlineExec.answer,
      engine: "ARIA_OFFLINE_ENGINE",
      generatedAt: new Date().toISOString(),
      executedActions: offlineExec.executedActions,
      ...(offlineExec.pendingConfirmations.length > 0
        ? { pendingConfirmations: offlineExec.pendingConfirmations }
        : {}),
      ...(offlineExec.uiActions.length > 0
        ? { uiActions: offlineExec.uiActions }
        : {}),
    };
  }

  return {
    answer: buildLocalVietnameseResponse(params.message, initialCtxJson),
    engine: "ARIA_OFFLINE_ENGINE",
    generatedAt: new Date().toISOString(),
  };
}

export async function analyzeVisionImage(params: {
  cameraCode: "CAM-01" | "CAM-02";
  imageBase64: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  fileName?: string;
  apiKey?: string;
}) {
  const key =
    params.apiKey?.trim() ||
    process.env.AI_API_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim();
  const isPpe = params.cameraCode === "CAM-01";
  const cameraName = isPpe
    ? "CAM-01 (An toàn Lao động PPE & LOTO)"
    : "CAM-02 (Kiểm định Chất lượng Đóng gói QC)";

  if (key) {
    try {
      const baseUrl = normalizeAiBaseUrl(process.env.AI_BASE_URL);
      const model = await resolveBestModelId(baseUrl, key);
      const rawBase64 = params.imageBase64.replace(/^data:image\/\w+;base64,/, "");
      const prompt = isPpe
        ? "Phân tích ảnh hiện trường nhà máy dưới góc độ An toàn Lao động PPE (mũ bảo hộ, áo phản quang, khu vực nguy hiểm). Trả lời 2 câu tiếng Việt súc tích kèm đánh giá Đạt hoặc Vi phạm."
        : "Phân tích ảnh dây chuyền đóng gói chai/sản phẩm thực phẩm dưới góc độ QC (nắp chai, móp méo, nhãn mác). Trả lời 2 câu tiếng Việt súc tích kèm đánh giá Đạt hoặc Lỗi.";

      const res = await requestJsonIpv4<{
        choices?: Array<{ message?: { content?: unknown } }>;
      }>(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          max_tokens: 300,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                {
                  type: "image_url",
                  image_url: { url: `data:${params.mimeType};base64,${rawBase64}` },
                },
              ],
            },
          ],
        }),
        timeoutMs: 25_000,
      });

      if (res.ok && res.data) {
        const json = res.data;
        const text = extractChatContent(json.choices?.[0]?.message?.content);
        if (text) {
          const flagged = /vi phạm|thiếu|lỗi|móp|hỏng|không đội/i.test(text);
          return {
            cameraCode: params.cameraCode,
            cameraName,
            eventType: isPpe
              ? flagged
                ? "PPE_VIOLATION"
                : "PPE_COMPLIANT"
              : flagged
              ? "QC_REJECT"
              : "QC_PASS",
            label: text.slice(0, 220),
            confidence: 96.8,
            actionTaken: flagged
              ? isPpe
                ? "Phát còi cảnh báo vùng LOTO & ghi log HSE"
                : "Kích hoạt tay gạt khí nén loại bỏ sản phẩm lỗi"
              : "Đạt chuẩn — Tiếp tục dây chuyền bình thường",
            severity: flagged ? "WARN" : "INFO",
            engine: "ARIA_EDGE_VISION",
          };
        }
      }
    } catch (err) {
      console.warn("[ARIA_VISION_FALLBACK]", err instanceof Error ? err.message : err);
    }
  }

  const fname = (params.fileName || "").toLowerCase();
  const simulatedDefect = /err|fail|defect|no-helmet|vipham|loi/i.test(fname);

  return {
    cameraCode: params.cameraCode,
    cameraName,
    eventType: isPpe
      ? simulatedDefect
        ? "PPE_VIOLATION"
        : "PPE_COMPLIANT"
      : simulatedDefect
      ? "QC_REJECT"
      : "QC_PASS",
    label: isPpe
      ? simulatedDefect
        ? "Phát hiện công nhân thiếu mũ bảo hộ trong vùng Bồn áp suất"
        : "Công nhân trang bị đầy đủ Mũ bảo hộ & Áo phản quang chuẩn PPE"
      : simulatedDefect
      ? "Phát hiện chai đóng nắp lệch / móp thân trên băng chuyền"
      : "100% chai thành phẩm đóng nắp chuẩn & thẳng hàng trên băng chuyền",
    confidence: simulatedDefect ? 96.4 : 98.7,
    actionTaken: simulatedDefect
      ? isPpe
        ? "Cảnh báo HSE tại chỗ & khóa cảnh báo vùng LOTO"
        : "Kích hoạt tay gạt khí nén loại bỏ chai lỗi"
      : "Đạt chuẩn kiểm định Thị giác Biên — Tiếp tục vận hành",
    severity: simulatedDefect ? "WARN" : "INFO",
    engine: "LOCAL_EDGE_VISION",
  };
}
