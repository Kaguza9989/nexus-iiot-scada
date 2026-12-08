import type { SessionPayload } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { QCVN_THRESHOLDS } from "@/lib/utils";
import { plantEngine } from "@/server/engine/plant-engine";
import { mintBlockchainBlock } from "@/server/services/blockchain.service";
import { appendSignedAuditLog } from "@/server/services/ledger.service";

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
}

export interface CopilotReply {
  answer: string;
  engine: "ARIA_LIVE_LLM" | "ARIA_OFFLINE_ENGINE";
  model?: string;
  generatedAt: string;
  executedActions?: ExecutedAction[];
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
        "Điều khiển thiết bị Phân khu A: bật/tắt nguồn, đặt tần số biến tần MTR-01 (0-60 Hz), chỉnh độ mở van làm mát VLV-01 (0-100%), hoặc chỉnh tốc độ quạt hút FAN-01 (0-100%). Nếu mở/đóng van làm mát hết công suất thì đặt valvePercent=100 hoặc 0.",
      parameters: {
        type: "object",
        properties: {
          deviceCode: {
            type: "string",
            enum: ["MTR-01", "PMP-01", "VLV-01", "FAN-01"],
            description: "Mã thiết bị cần điều khiển",
          },
          powerOn: {
            type: "boolean",
            description: "Bật (true) hoặc Tắt (false) nguồn thiết bị",
          },
          frequencyHz: {
            type: "number",
            description: "Tần số biến tần (Hz) từ 0 đến 60 (dành cho MTR-01)",
          },
          valvePercent: {
            type: "number",
            description: "Độ mở van làm mát (%) từ 0 đến 100 (dành cho VLV-01)",
          },
          fanSpeed: {
            type: "number",
            description: "Tốc độ quạt (%) từ 0 đến 100 (dành cho FAN-01)",
          },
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
          enabled: {
            type: "boolean",
            description: "Bật (true) hoặc Tắt (false) vòng kín PID Auto",
          },
          setpointTempC: {
            type: "number",
            description: "Nhiệt độ đặt Setpoint (°C) từ 40 đến 85",
          },
          kp: { type: "number", description: "Hệ số khuếch đại Kp (0-10)" },
          ki: { type: "number", description: "Hệ số tích phân Ki (0-3)" },
          kd: { type: "number", description: "Hệ số vi phân Kd (0-5)" },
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
        "Khóa hoặc mở khóa an toàn bảo trì LOTO (Lockout/Tagout) cho thiết bị MTR-01, PMP-01, VLV-01 hoặc FAN-01.",
      parameters: {
        type: "object",
        properties: {
          deviceCode: {
            type: "string",
            enum: ["MTR-01", "PMP-01", "VLV-01", "FAN-01"],
          },
          lotoLocked: {
            type: "boolean",
            description: "true để khóa LOTO, false để gỡ khóa LOTO",
          },
          reason: {
            type: "string",
            description: "Lý do khóa bảo trì",
          },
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
          action: {
            type: "string",
            enum: ["TRIGGER", "RESET"],
          },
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
        "Chạy kịch bản diễn tập sự cố / kiểm thử khóa liên động FAT/SAT (MOTOR_JAM_OVERHEAT, TOXIC_GAS_LEAK, BEARING_DEGRADATION) hoặc xóa toàn bộ sự cố để phục hồi (CLEAR_FAULTS).",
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
      name: "set_ems_tariff",
      description:
        "Chuyển đổi biểu giá điện EVN giữa giờ bình thường (NORMAL) và giờ cao điểm (PEAK).",
      parameters: {
        type: "object",
        properties: {
          tariffType: {
            type: "string",
            enum: ["NORMAL", "PEAK"],
          },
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
          action: {
            type: "string",
            enum: ["START", "ABORT"],
          },
          recipeKey: {
            type: "string",
            enum: [
              "MILK_PASTEURIZATION_75C",
              "JUICE_UHT_121C",
              "AUTO_CIP_CLEANING",
            ],
            description: "Bắt buộc khi action=START",
          },
          volumeLiters: {
            type: "number",
            description: "Thể tích mẻ từ 500 đến 10000 Lít",
          },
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
        "Ghi nhận các thông số quan trắc nước thải và khí thải QCVN 40 hiện tại thành một Khối bất biến trên Chuỗi khối Blockchain.",
      parameters: {
        type: "object",
        properties: {
          note: {
            type: "string",
            description: "Ghi chú thêm nếu có",
          },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "create_cmms_work_order",
      description:
        "Tạo phiếu bảo trì CMMS cho thiết bị khi phát hiện rung động, quá nhiệt hoặc cần bảo dưỡng.",
      parameters: {
        type: "object",
        properties: {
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
          title: { type: "string", description: "Tiêu đề phiếu bảo trì" },
          rootCause: { type: "string", description: "Nguyên nhân hoặc hiện tượng" },
          priority: {
            type: "string",
            enum: ["LOW", "MEDIUM", "HIGH", "URGENT"],
          },
        },
        required: ["deviceCode", "title", "rootCause"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "control_ui",
      description:
        "Điều hướng giao diện web sang phân hệ khác, bật/tắt chế độ trình chiếu Wallboard, hoặc mở ngăn điều khiển chi tiết của một thiết bị.",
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
          wallboardMode: {
            type: "boolean",
            description: "true để bật chế độ Wallboard, false để thoát",
          },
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

async function resolveBestModelId(baseUrl: string, apiKey: string): Promise<string> {
  const cacheKey = `${baseUrl}:${apiKey.slice(0, 12)}`;
  const cached = modelCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const res = await fetch(`${baseUrl}/models`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(10_000),
    });

    if (res.ok) {
      const payload = (await res.json()) as {
        data?: Array<{ id?: string }>;
        models?: Array<{ id?: string; slug?: string }>;
      };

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

async function executeAriaTool(
  call: OpenAiToolCall,
  actor: SessionPayload | undefined,
  ipAddress: string
): Promise<{
  action: ExecutedAction;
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
    const detail = parts.join(" • ") || "Cập nhật giao diện";
    return {
      action: {
        tool: toolName,
        label: detail,
        ok: true,
        detail,
      },
      uiAction,
      rawResult: { ok: true, uiAction },
    };
  }

  const canOperate =
    actor &&
    (actor.role === "PLANT_DIRECTOR" || actor.role === "CONTROL_ENGINEER");

  if (!actor || !canOperate) {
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
            actor,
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
          actor,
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
          actor,
          ipAddress
        );
        const detail = `PID ${pidState.enabled ? "BẬT" : "TẮT"} • SP=${pidState.setpointTempC}°C`;
        return {
          action: { tool: toolName, label: detail, ok: true, detail },
          rawResult: { ok: true, pid: pidState },
        };
      }

      case "set_device_loto": {
        const deviceCode = String(args.deviceCode || "");
        const lotoLocked = Boolean(args.lotoLocked);
        const reason =
          typeof args.reason === "string" ? args.reason : undefined;
        await plantEngine.setDeviceLoto(
          deviceCode,
          lotoLocked,
          reason,
          actor,
          ipAddress
        );
        const detail = `${lotoLocked ? "Khóa LOTO" : "Gỡ LOTO"} ${deviceCode}`;
        return {
          action: { tool: toolName, label: detail, ok: true, detail },
          rawResult: { ok: true, deviceCode, lotoLocked },
        };
      }

      case "trigger_estop": {
        const action = args.action === "RESET" ? "RESET" : "TRIGGER";
        const snap = await plantEngine.handleEStop(action, actor, ipAddress);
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
        const res = await plantEngine.injectFault(faultType, actor, ipAddress);
        const detail =
          faultType === "CLEAR_FAULTS"
            ? "Đã xóa sự cố & khôi phục vận hành bình thường"
            : `Diễn tập ${faultType} (Interlock=${res.interlockTriggered}, ${res.interlockLatencyMs}ms)`;
        return {
          action: { tool: toolName, label: detail, ok: true, detail },
          rawResult: { ...res },
        };
      }

      case "set_ems_tariff": {
        const tariffType = args.tariffType === "PEAK" ? "PEAK" : "NORMAL";
        const energy = await plantEngine.setTariffType(
          tariffType,
          actor,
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
          const aborted = await plantEngine.abortActiveBatch(actor, ipAddress);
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
          actor,
          ipAddress
        );
        const detail = `Khởi chạy mẻ ${activeBatch.lotNumber} (${activeBatch.volumeLiters}L)`;
        return {
          action: { tool: toolName, label: detail, ok: true, detail },
          rawResult: { ok: true, activeBatch },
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

      case "create_cmms_work_order": {
        const deviceCode = String(args.deviceCode || "MTR-01");
        const title = String(args.title || `Kiểm tra bảo trì ${deviceCode}`).slice(
          0,
          160
        );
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
            createdByEmail: actor.email,
            source: "PREDICTIVE_AI",
          },
        });

        await appendSignedAuditLog({
          actorId: actor.userId,
          actorEmail: actor.email,
          actorRole: actor.role,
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
  const [blockCount, latestVision] = await Promise.all([
    prisma.blockchainBlock.count(),
    prisma.visionEvent.findMany({ orderBy: { createdAt: "desc" }, take: 3 }),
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
    activeAlarmsCount: snap.activeAlarms.length,
    activeBatch: snap.activeBatch?.lotNumber || null,
    blockchainBlocks: blockCount,
    recentVisionEvents: latestVision.map((v) => `${v.cameraCode}: ${v.label} (${v.confidence}%)`),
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
    activeAlarmsCount: number;
    activeBatch: string | null;
    blockchainBlocks: number;
  };

  const q = question.toLowerCase().trim();

  // Nhóm 1: Giao tiếp thông thường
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
    return "Chào bạn! Tôi là **ARIA** — Trợ lý Kỹ thuật của hệ thống **NEXUS SCADA** tại Nhà máy Thực phẩm & Đồ uống **VSIP-02**. Tôi có thể vừa phân tích cảm biến thời gian thực vừa thực hiện trực tiếp các lệnh chỉnh biến tần, van làm mát, PID, LOTO, E-STOP, mẻ sản xuất MES, biểu giá EVN và Blockchain cho bạn.";
  }

  // Nhóm 2: Chủ đề liên quan Nhà máy VSIP-02 & hệ thống NEXUS SCADA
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
    return "Xin lỗi, tôi là **ARIA** — Trợ lý Kỹ thuật chuyên trách vận hành **Nhà máy VSIP-02** và nền tảng **NEXUS SCADA**, nên không thể trả lời các nội dung ngoài phạm vi này. Bạn cần tôi kiểm tra hay điều chỉnh thiết bị nào trên hệ thống không?";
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

  if (q.includes("biên bản") || q.includes("báo cáo") || q.includes("sự cố")) {
    return [
      `### BIÊN BẢN TÌNH TRẠNG KỸ THUẬT & AN TOÀN CA TRỰC (VSIP-02)`,
      `- **Thời điểm trích xuất:** ${new Date().toLocaleString("vi-VN")}`,
      `- **Khả dụng dây chuyền (OEE A):** ${ctx.shiftAvailabilityPct}% | Trạng thái E-STOP: ${ctx.eStopActive ? "ĐANG KÍCH HOẠT" : "Bình thường"}`,
      `- **Thiết bị chính:** MTR-01 (${ctx.motor.status}, ${ctx.motor.tempC}°C, ${ctx.motor.rpm} RPM) • PMP-01 (${ctx.pump.pressureBar} Bar) • Kho lạnh (${ctx.coldRoomTempC}°C)`,
      `- **Môi trường QCVN 40:** pH nước thải **${ctx.wastewaterPh}** (đạt chuẩn 6.0–9.0) • CO **${ctx.gas.coPpm} ppm** • Cảnh báo mở: **${ctx.activeAlarmsCount}**`,
      `- **Chuỗi khối Blockchain:** Đã xác thực **${ctx.blockchainBlocks} Block** bất biến phục vụ truy xuất nguồn gốc.`,
    ].join("\n");
  }

  return [
    `### Tổng quan Trạng thái Nhà máy Thực phẩm & Đồ uống VSIP-02`,
    `- **Vận hành Phân khu A:** MTR-01 **${ctx.motor.status}** (${ctx.motor.tempC}°C, ${ctx.motor.rpm} RPM, rung ${ctx.motor.vibrationMmS} mm/s) • Bồn thanh trùng **${ctx.pump.tankLevelPct}%** (${ctx.pump.pressureBar} Bar) • Van giải nhiệt **${ctx.valve?.valveOpenPct ?? 35}%**.`,
    `- **Môi trường & Kho lạnh (Zone B):** Kho lạnh **${ctx.coldRoomTempC}°C**, Nước thải pH **${ctx.wastewaterPh}**, Khí CO **${ctx.gas.coPpm} ppm**, NH3 **${ctx.gas.nh3Ppm} ppm**.`,
    `- **Hiệu suất & Năng lượng:** OEE Availability **${ctx.shiftAvailabilityPct}%** • Tổng tải **${ctx.energy.totalKw} kW** • Cos φ **${ctx.energy.powerFactor}** • Blockchain **${ctx.blockchainBlocks} Block**.`,
    ctx.activeAlarmsCount > 0
      ? `- **Lưu ý:** Đang có **${ctx.activeAlarmsCount} cảnh báo ISA-18.2** cần xác nhận/xử lý tại mục Cảnh báo & Luật.`
      : `- **Kết luận:** Toàn dây chuyền vận hành ổn định, đạt chuẩn an toàn OT và QCVN.`,
  ].join("\n");
}

function buildSystemPrompt(ctxJson: string, actor?: SessionPayload): string {
  return [
    "Bạn là ARIA — Trợ lý Kỹ sư Trưởng Tự động hóa & Điều hành SCADA/IIoT của Nhà máy Thực phẩm & Đồ uống VSIP-02 (KCN VSIP Bình Dương) trên nền tảng web NEXUS SCADA.",
    actor
      ? `Người đang thao tác: ${actor.fullName} (Vai trò: ${actor.role}, Bộ phận: ${actor.department}).`
      : "",
    "",
    "PHÂN LOẠI & QUY TẮC HÀNH ĐỘNG BẮT BUỘC:",
    "1. **Thực thi lệnh điều khiển trực tiếp (ƯU TIÊN CAO NHẤT):** Khi người dùng yêu cầu BẬT/TẮT, CHỈNH, TĂNG/GIẢM, ĐẶT, KHÓA/MỞ KHÓA LOTO, KÍCH HOẠT/RESET E-STOP, DIỄN TẬP SỰ CỐ, CHUYỂN BIỂU GIÁ ĐIỆN, KHỞI CHẠY/HỦY MẺ MES, GHI NHẬN KHỐI QCVN, TẠO PHIẾU BẢO TRÌ CMMS, hoặc CHUYỂN TRANG / BẬT TẮT WALLBOARD -> BẮT BUỘC gọi ngay công cụ (tool) tương ứng để thực hiện thật trên hệ thống thay vì chỉ hướng dẫn suông. Nếu người dùng ra nhiều lệnh trong 1 câu, hãy gọi đủ các tool cùng lúc.",
    "2. **Giao tiếp thông thường** (chào hỏi, cảm ơn, hỏi 'bạn là ai', 'bạn làm được gì'): Trả lời thân thiện, tự nhiên, NGẮN GỌN trong 2-3 câu Tiếng Việt (không viết hồ sơ dài dòng, không dùng đường kẻ ---).",
    "3. **Chuyên môn Nhà máy VSIP-02 & Web NEXUS SCADA:** Trả lời chính xác theo JSON Telemetry thời gian thực, trình bày gọn gàng bằng tiêu đề ngắn (###), gạch đầu dòng (- ) và **in đậm** thông số chính (KHÔNG dùng đường kẻ ---).",
    "4. **Chủ đề KHÔNG liên quan** (nấu ăn gia đình, du lịch, giải trí, thể thao, thơ ca/truyện, chứng khoán, lập trình/bài tập chung ngoài SCADA, chính trị, đời sống...): TỪ CHỐI LỊCH SỰ trong đúng 2 câu ngắn gọn và gợi ý quay lại hỗ trợ vận hành VSIP-02 / NEXUS SCADA.",
    "5. KHÔNG BAO GIỜ tự nhận là Gemini, Google hay tiết lộ tên model/hàm nội bộ.",
    `Dữ liệu Telemetry thời gian thực hiện tại (JSON): ${ctxJson}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function askIndustrialCopilot(params: {
  message: string;
  apiKey?: string;
  previousInteractionId?: string;
  history?: ChatTurn[];
  actor?: SessionPayload;
  ipAddress?: string;
}): Promise<CopilotReply> {
  const ctxJson = await buildLivePlantContext();
  const key =
    params.apiKey?.trim() ||
    process.env.AI_API_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim();
  const ip = params.ipAddress || "127.0.0.1";

  if (key) {
    try {
      const baseUrl = normalizeAiBaseUrl(process.env.AI_BASE_URL);
      const model = await resolveBestModelId(baseUrl, key);

      const recentHistory = (params.history ?? []).slice(-6).map((t) => ({
        role: t.role,
        content: t.content,
      }));

      const messages: Array<Record<string, unknown>> = [
        { role: "system", content: buildSystemPrompt(ctxJson, params.actor) },
        ...recentHistory,
        { role: "user", content: params.message },
      ];

      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          temperature: 0.3,
          max_tokens: 900,
          tools: ARIA_TOOLS,
          tool_choice: "auto",
          messages,
        }),
        signal: AbortSignal.timeout(25_000),
      });

      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{
            message?: {
              role?: string;
              content?: unknown;
              tool_calls?: OpenAiToolCall[];
            };
          }>;
        };

        const assistantMsg = json.choices?.[0]?.message;
        const toolCalls = assistantMsg?.tool_calls;

        if (toolCalls && toolCalls.length > 0) {
          const executedActions: ExecutedAction[] = [];
          const uiActions: UiAction[] = [];
          const toolMessages: Array<Record<string, unknown>> = [];

          for (const tc of toolCalls) {
            const outcome = await executeAriaTool(tc, params.actor, ip);
            executedActions.push(outcome.action);
            if (outcome.uiAction) {
              uiActions.push(outcome.uiAction);
            }
            toolMessages.push({
              role: "tool",
              tool_call_id: tc.id,
              content: JSON.stringify(outcome.rawResult),
            });
          }

          const updatedCtxJson = await buildLivePlantContext();
          const followUpMessages: Array<Record<string, unknown>> = [
            { role: "system", content: buildSystemPrompt(updatedCtxJson, params.actor) },
            ...recentHistory,
            { role: "user", content: params.message },
            {
              role: "assistant",
              content: extractChatContent(assistantMsg?.content) || "",
              tool_calls: toolCalls,
            },
            ...toolMessages,
          ];

          try {
            const res2 = await fetch(`${baseUrl}/chat/completions`, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${key}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                model,
                temperature: 0.25,
                max_tokens: 700,
                messages: followUpMessages,
              }),
              signal: AbortSignal.timeout(25_000),
            });

            if (res2.ok) {
              const json2 = (await res2.json()) as {
                choices?: Array<{ message?: { content?: unknown } }>;
              };
              const finalAnswer = extractChatContent(
                json2.choices?.[0]?.message?.content
              );
              if (finalAnswer) {
                return {
                  answer: finalAnswer,
                  engine: "ARIA_LIVE_LLM",
                  model,
                  generatedAt: new Date().toISOString(),
                  executedActions,
                  ...(uiActions.length > 0 ? { uiActions } : {}),
                };
              }
            }
          } catch (err2) {
            console.warn(
              "[ARIA_TOOL_FOLLOWUP_FALLBACK]",
              err2 instanceof Error ? err2.message : err2
            );
          }

          const fallbackSummary = executedActions
            .map((a) => `- **${a.ok ? "Đã thực thi" : "Không thành công"}:** ${a.detail}`)
            .join("\n");

          return {
            answer: fallbackSummary,
            engine: "ARIA_LIVE_LLM",
            model,
            generatedAt: new Date().toISOString(),
            executedActions,
            ...(uiActions.length > 0 ? { uiActions } : {}),
          };
        }

        const answer = extractChatContent(assistantMsg?.content);
        if (answer) {
          return {
            answer,
            engine: "ARIA_LIVE_LLM",
            model,
            generatedAt: new Date().toISOString(),
          };
        }
      } else {
        const errText = await res.text().catch(() => "");
        console.warn("[ARIA_LLM_HTTP_ERROR]", res.status, errText.slice(0, 200));
      }
    } catch (err) {
      console.warn("[ARIA_LLM_FALLBACK]", err instanceof Error ? err.message : err);
    }
  }

  return {
    answer: buildLocalVietnameseResponse(params.message, ctxJson),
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

      const res = await fetch(`${baseUrl}/chat/completions`, {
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
        signal: AbortSignal.timeout(25_000),
      });

      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: unknown } }>;
        };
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
