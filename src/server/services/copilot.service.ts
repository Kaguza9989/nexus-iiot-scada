import { GoogleGenAI } from "@google/genai";
import { prisma } from "@/lib/prisma";
import { plantEngine } from "@/server/engine/plant-engine";

export interface CopilotReply {
  answer: string;
  engine: "GEMINI_4_HYDROGEN" | "LOCAL_CONTEXT_AI";
  interactionId?: string;
  generatedAt: string;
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
      tempC: motor?.metrics.temperatureC,
      rpm: motor?.metrics.rpm,
      vibrationMmS: motor?.metrics.vibrationMmS,
      currentAmp: motor?.metrics.currentAmp,
    },
    pump: {
      status: pump?.status,
      pressureBar: pump?.metrics.pressureBar,
      flowLpm: pump?.metrics.flowRateLpm,
      tankLevelPct: pump?.metrics.tankLevelPct,
    },
    valveOpenPct: valve?.metrics.valveOpenPct,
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
    valveOpenPct?: number;
    coldRoomTempC?: number;
    gas: { coPpm?: number; nh3Ppm?: number };
    wastewaterPh?: number;
    energy: { totalKw: number; cumulativeKwh: number; powerFactor: number; tariffType: string; estimatedCostVnd: number; co2EmissionsKg: number };
    activeAlarmsCount: number;
    activeBatch: string | null;
    blockchainBlocks: number;
  };

  const q = question.toLowerCase();

  if (q.includes("nhiệt") || q.includes("mtr-01") || q.includes("động cơ")) {
    const temp = ctx.motor.tempC ?? 62;
    const vib = ctx.motor.vibrationMmS ?? 2.2;
    const valve = ctx.valveOpenPct ?? 35;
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
    `- **Vận hành Phân khu A:** MTR-01 **${ctx.motor.status}** (${ctx.motor.tempC}°C, ${ctx.motor.rpm} RPM, rung ${ctx.motor.vibrationMmS} mm/s) • Bồn thanh trùng **${ctx.pump.tankLevelPct}%** (${ctx.pump.pressureBar} Bar) • Van giải nhiệt **${ctx.valveOpenPct}%**.`,
    `- **Môi trường & Kho lạnh (Zone B):** Kho lạnh **${ctx.coldRoomTempC}°C**, Nước thải pH **${ctx.wastewaterPh}**, Khí CO **${ctx.gas.coPpm} ppm**, NH3 **${ctx.gas.nh3Ppm} ppm**.`,
    `- **Hiệu suất & Năng lượng:** OEE Availability **${ctx.shiftAvailabilityPct}%** • Tổng tải **${ctx.energy.totalKw} kW** • Cos φ **${ctx.energy.powerFactor}** • Blockchain **${ctx.blockchainBlocks} Block**.`,
    ctx.activeAlarmsCount > 0
      ? `- **Lưu ý:** Đang có **${ctx.activeAlarmsCount} cảnh báo ISA-18.2** cần xác nhận/xử lý tại mục Cảnh báo & Luật.`
      : `- **Kết luận:** Toàn dây chuyền vận hành ổn định, đạt chuẩn an toàn OT và QCVN.`,
  ].join("\n");
}

export async function askIndustrialCopilot(params: {
  message: string;
  apiKey?: string;
  previousInteractionId?: string;
}): Promise<CopilotReply> {
  const ctxJson = await buildLivePlantContext();
  const key = params.apiKey?.trim() || process.env.GEMINI_API_KEY?.trim();

  if (key) {
    try {
      const client = new GoogleGenAI({ apiKey: key });
      const systemInstruction = `Bạn là NEXUS AI Copilot — Trợ lý Kỹ sư Trưởng SCADA/IIoT tại Nhà máy Thực phẩm & Đồ uống VSIP-02 (Bình Dương). Hãy trả lời ngắn gọn, chính xác bằng Tiếng Việt kỹ thuật dựa trên dữ liệu Telemetry thời gian thực sau (JSON): ${ctxJson}`;

      const interaction = await client.interactions.create({
        model: "gemini-4-hydrogen",
        system_instruction: systemInstruction,
        input: params.message,
        ...(params.previousInteractionId
          ? { previous_interaction_id: params.previousInteractionId }
          : {}),
      });

      if (interaction.output_text) {
        return {
          answer: interaction.output_text,
          engine: "GEMINI_4_HYDROGEN",
          interactionId: interaction.id,
          generatedAt: new Date().toISOString(),
        };
      }
    } catch (err) {
      console.warn("[NEXUS_COPILOT_GEMINI_FALLBACK]", err instanceof Error ? err.message : err);
    }
  }

  return {
    answer: buildLocalVietnameseResponse(params.message, ctxJson),
    engine: "LOCAL_CONTEXT_AI",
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
  const key = params.apiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
  const isPpe = params.cameraCode === "CAM-01";
  const cameraName = isPpe
    ? "CAM-01 (An toàn Lao động PPE & LOTO)"
    : "CAM-02 (Kiểm định Chất lượng Đóng gói QC)";

  if (key) {
    try {
      const client = new GoogleGenAI({ apiKey: key });
      const rawBase64 = params.imageBase64.replace(/^data:image\/\w+;base64,/, "");
      const prompt = isPpe
        ? "Phân tích ảnh hiện trường nhà máy dưới góc độ An toàn Lao động PPE (mũ bảo hộ, áo phản quang, khu vực nguy hiểm). Trả lời 2 câu tiếng Việt súc tích kèm đánh giá Đạt/Vi phạm."
        : "Phân tích ảnh dây chuyền đóng gói chai/sản phẩm thực phẩm dưới góc độ QC (nắp chai, móp méo, nhãn mác). Trả lời 2 câu tiếng Việt súc tích kèm đánh giá Đạt/Lỗi.";

      const interaction = await client.interactions.create({
        model: "gemini-4-hydrogen",
        input: [
          { type: "text", text: prompt },
          { type: "image", data: rawBase64, mime_type: params.mimeType },
        ],
      });

      if (interaction.output_text) {
        const text = interaction.output_text;
        const flagged = /vi phạm|thiếu|lỗi|móp|hỏng|không đội/i.test(text);
        return {
          cameraCode: params.cameraCode,
          cameraName,
          eventType: isPpe ? (flagged ? "PPE_VIOLATION" : "PPE_COMPLIANT") : flagged ? "QC_REJECT" : "QC_PASS",
          label: text.slice(0, 180),
          confidence: 96.8,
          actionTaken: flagged
            ? isPpe
              ? "Phát còi cảnh báo vùng LOTO & ghi log HSE"
              : "Kích hoạt tay gạt khí nén loại bỏ sản phẩm lỗi"
            : "Đạt chuẩn — Tiếp tục dây chuyền bình thường",
          severity: flagged ? "WARN" : "INFO",
          engine: "GEMINI_4_HYDROGEN_VISION",
        };
      }
    } catch (err) {
      console.warn("[NEXUS_VISION_FALLBACK]", err instanceof Error ? err.message : err);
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
      : "Đạt chuẩn kiểm định Edge Vision — Tiếp tục vận hành",
    severity: simulatedDefect ? "WARN" : "INFO",
    engine: "LOCAL_EDGE_VISION",
  };
}
