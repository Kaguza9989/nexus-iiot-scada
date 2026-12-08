import { prisma } from "@/lib/prisma";
import { safeJsonParse } from "@/lib/utils";
import { findRecipe, type BatchRecipe } from "@/lib/recipes";
import type { SessionPayload } from "@/lib/auth";

export interface DeviceControlState {
  powerOn?: boolean;
  frequencyHz?: number;
  valvePercent?: number;
  fanSpeed?: number;
}

export interface DeviceMetrics {
  temperatureC?: number;
  vibrationMmS?: number;
  rpm?: number;
  currentAmp?: number;
  pressureBar?: number;
  flowRateLpm?: number;
  tankLevelPct?: number;
  valveOpenPct?: number;
  pm25UgM3?: number;
  coPpm?: number;
  nh3Ppm?: number;
  humidityPct?: number;
  phLevel?: number;
  wastewaterFlowLpm?: number;
}

export interface DeviceSnapshotItem {
  id: string;
  deviceCode: string;
  name: string;
  zone: "ZONE_A" | "ZONE_B";
  deviceType: string;
  protocol: string;
  status: string;
  isOnline: boolean;
  isHardwareLive: boolean;
  lotoLocked: boolean;
  lotoReason: string | null;
  lotoLockedBy: string | null;
  lotoLockedAt: string | null;
  controlState: DeviceControlState;
  metrics: DeviceMetrics;
  lastHeartbeatAt: string;
}

export interface ActiveAlarmSummary {
  id: string;
  deviceCode: string;
  zone: string;
  severity: string;
  priorityLevel: string;
  title: string;
  message: string;
  autoActionTaken: string | null;
  status: string;
  ackNote: string | null;
  acknowledgedBy: string | null;
  acknowledgedAt: string | null;
  createdAt: string;
}

export interface EnergySnapshotState {
  zoneAKw: number;
  zoneBKw: number;
  coldRoomKw: number;
  totalKw: number;
  cumulativeKwh: number;
  powerFactor: number;
  tariffType: "NORMAL" | "PEAK";
  estimatedCostVnd: number;
  co2EmissionsKg: number;
  lowPowerFactorWarning: boolean;
}

export interface ActiveBatchState {
  id: string;
  batchCode: string;
  lotNumber: string;
  recipeKey: string;
  recipeName: string;
  targetTempC: number;
  targetPressureBar: number;
  volumeLiters: number;
  peakTempC: number;
  holdDurationSec: number;
  haccpStatus: string;
  currentStageIndex: number;
  currentStageName: string;
  stageDescription: string;
  totalStages: number;
  progressPct: number;
  status: string;
  startedAt: string;
}

export interface PlantSnapshot {
  timestamp: string;
  eStopActive: boolean;
  activeFaults: string[];
  lastInterlockLatencyMs: number | null;
  lastInterlockMessage: string | null;
  devices: DeviceSnapshotItem[];
  activeAlarms: ActiveAlarmSummary[];
  energy: EnergySnapshotState;
  activeBatch: ActiveBatchState | null;
  shiftAvailabilityPct: number;
}

interface CachedRule {
  id: string;
  name: string;
  enabled: boolean;
  sourceDeviceCode: string;
  metricKey: string;
  operator: string;
  threshold: number;
  targetDeviceCode: string;
  targetAction: string;
  severity: string;
  cooldownSec: number;
  lastTriggeredMs: number;
}

type Subscriber = (snapshot: PlantSnapshot) => void;

class HybridPlantEngine {
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private timer: NodeJS.Timeout | null = null;
  private subscribers = new Set<Subscriber>();

  private devices = new Map<string, DeviceSnapshotItem>();
  private rules: CachedRule[] = [];
  private activeAlarms: ActiveAlarmSummary[] = [];

  private tickCount = 0;
  private eStopActive = false;
  private activeFaults = new Set<string>();
  private hardwareOverrideUntil = new Map<string, number>();
  private lastInterlockLatencyMs: number | null = null;
  private lastInterlockMessage: string | null = null;
  private ruleEvalBusy = false;

  // Rolling 8-hour shift OEE counters (baseline ~91.5% availability, adjusts smoothly per second)
  private shiftPlannedSec = 27000;
  private shiftRunSec = 24700;

  // EMS State
  private cumulativeKwh = 418.4;
  private tariffType: "NORMAL" | "PEAK" = "NORMAL";
  private energy: EnergySnapshotState = {
    zoneAKw: 16.4,
    zoneBKw: 5.2,
    coldRoomKw: 18.6,
    totalKw: 40.2,
    cumulativeKwh: 418.4,
    powerFactor: 0.94,
    tariffType: "NORMAL",
    estimatedCostVnd: 766927,
    co2EmissionsKg: 283.09,
    lowPowerFactorWarning: false,
  };

  // MES Batch State
  private activeBatch: ActiveBatchState | null = null;
  private activeRecipeObj: BatchRecipe | null = null;
  private batchElapsedTicks = 0;
  private lastBatchStageApplied = -1;
  private batchPeakTempC = 0;
  private batchHoldDurationSec = 0;

  async ensureInitialized() {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      await this.loadFromDatabase();
      this.startLoop();
      this.initialized = true;
    })();

    return this.initPromise;
  }

  async loadFromDatabase() {
    const [dbDevices, dbRules, dbAlarms, latestEnergy, runningBatch] = await Promise.all([
      prisma.device.findMany({ orderBy: [{ zone: "asc" }, { deviceCode: "asc" }] }),
      prisma.automationRule.findMany({ where: { enabled: true } }),
      prisma.alarmEvent.findMany({
        where: { status: { in: ["UNACK", "ACK"] } },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.energySnapshot.findFirst({ orderBy: { recordedAt: "desc" } }),
      prisma.batchOrder.findFirst({
        where: { status: "RUNNING" },
        orderBy: { startedAt: "desc" },
      }),
    ]);

    this.devices.clear();
    for (const d of dbDevices) {
      this.devices.set(d.deviceCode, {
        id: d.id,
        deviceCode: d.deviceCode,
        name: d.name,
        zone: d.zone as "ZONE_A" | "ZONE_B",
        deviceType: d.deviceType,
        protocol: d.protocol,
        status: d.status,
        isOnline: d.isOnline,
        isHardwareLive: d.isHardwareLive,
        lotoLocked: d.lotoLocked,
        lotoReason: d.lotoReason,
        lotoLockedBy: d.lotoLockedBy,
        lotoLockedAt: d.lotoLockedAt ? d.lotoLockedAt.toISOString() : null,
        controlState: safeJsonParse<DeviceControlState>(d.controlStateJson, {}),
        metrics: safeJsonParse<DeviceMetrics>(d.lastMetricsJson, {}),
        lastHeartbeatAt: d.lastHeartbeatAt.toISOString(),
      });
    }

    this.rules = dbRules.map((r) => ({
      id: r.id,
      name: r.name,
      enabled: r.enabled,
      sourceDeviceCode: r.sourceDeviceCode,
      metricKey: r.metricKey,
      operator: r.operator,
      threshold: r.threshold,
      targetDeviceCode: r.targetDeviceCode,
      targetAction: r.targetAction,
      severity: r.severity,
      cooldownSec: r.cooldownSec,
      lastTriggeredMs: r.lastTriggeredAt ? r.lastTriggeredAt.getTime() : 0,
    }));

    this.activeAlarms = dbAlarms.map((a) => ({
      id: a.id,
      deviceCode: a.deviceCode,
      zone: a.zone,
      severity: a.severity,
      priorityLevel: a.priorityLevel,
      title: a.title,
      message: a.message,
      autoActionTaken: a.autoActionTaken,
      status: a.status,
      ackNote: a.ackNote,
      acknowledgedBy: a.acknowledgedBy,
      acknowledgedAt: a.acknowledgedAt ? a.acknowledgedAt.toISOString() : null,
      createdAt: a.createdAt.toISOString(),
    }));

    if (latestEnergy) {
      this.cumulativeKwh = latestEnergy.cumulativeKwh;
      this.tariffType = (latestEnergy.tariffType as "NORMAL" | "PEAK") || "NORMAL";
      this.energy = {
        zoneAKw: latestEnergy.zoneAKw,
        zoneBKw: latestEnergy.zoneBKw,
        coldRoomKw: latestEnergy.coldRoomKw,
        totalKw: latestEnergy.totalKw,
        cumulativeKwh: latestEnergy.cumulativeKwh,
        powerFactor: latestEnergy.powerFactor,
        tariffType: this.tariffType,
        estimatedCostVnd: latestEnergy.estimatedCostVnd,
        co2EmissionsKg: latestEnergy.co2EmissionsKg,
        lowPowerFactorWarning: latestEnergy.powerFactor < 0.9,
      };
    }

    if (runningBatch) {
      const recipe = findRecipe(runningBatch.recipeKey);
      if (recipe) {
        this.activeRecipeObj = recipe;
        this.batchElapsedTicks = 0;
        this.lastBatchStageApplied = -1;
        this.batchPeakTempC = runningBatch.peakTempC || 0;
        this.batchHoldDurationSec = runningBatch.holdDurationSec || 0;
        this.activeBatch = {
          id: runningBatch.id,
          batchCode: runningBatch.batchCode,
          lotNumber: runningBatch.lotNumber || runningBatch.batchCode,
          recipeKey: runningBatch.recipeKey,
          recipeName: runningBatch.recipeName,
          targetTempC: runningBatch.targetTempC,
          targetPressureBar: runningBatch.targetPressureBar,
          volumeLiters: runningBatch.volumeLiters,
          peakTempC: this.batchPeakTempC,
          holdDurationSec: this.batchHoldDurationSec,
          haccpStatus: runningBatch.haccpStatus || "PENDING",
          currentStageIndex: runningBatch.currentStageIndex,
          currentStageName: runningBatch.currentStageName,
          stageDescription: recipe.stages[runningBatch.currentStageIndex]?.description || "",
          totalStages: recipe.stages.length,
          progressPct: runningBatch.progressPct,
          status: runningBatch.status,
          startedAt: runningBatch.startedAt.toISOString(),
        };
      }
    }
  }

  async reloadRules() {
    const dbRules = await prisma.automationRule.findMany({ where: { enabled: true } });
    this.rules = dbRules.map((r) => ({
      id: r.id,
      name: r.name,
      enabled: r.enabled,
      sourceDeviceCode: r.sourceDeviceCode,
      metricKey: r.metricKey,
      operator: r.operator,
      threshold: r.threshold,
      targetDeviceCode: r.targetDeviceCode,
      targetAction: r.targetAction,
      severity: r.severity,
      cooldownSec: r.cooldownSec,
      lastTriggeredMs: r.lastTriggeredAt ? r.lastTriggeredAt.getTime() : 0,
    }));
  }

  async reloadAlarms() {
    const dbAlarms = await prisma.alarmEvent.findMany({
      where: { status: { in: ["UNACK", "ACK"] } },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    this.activeAlarms = dbAlarms.map((a) => ({
      id: a.id,
      deviceCode: a.deviceCode,
      zone: a.zone,
      severity: a.severity,
      priorityLevel: a.priorityLevel,
      title: a.title,
      message: a.message,
      autoActionTaken: a.autoActionTaken,
      status: a.status,
      ackNote: a.ackNote,
      acknowledgedBy: a.acknowledgedBy,
      acknowledgedAt: a.acknowledgedAt ? a.acknowledgedAt.toISOString() : null,
      createdAt: a.createdAt.toISOString(),
    }));
    this.broadcast();
  }

  getShiftAvailabilityPct(): number {
    return Math.max(50, Math.min(99, Math.round((this.shiftRunSec / Math.max(1, this.shiftPlannedSec)) * 100)));
  }

  private startLoop() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, 1000);
  }

  subscribe(listener: Subscriber): () => void {
    this.subscribers.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.subscribers.delete(listener);
    };
  }

  getSnapshot(): PlantSnapshot {
    return {
      timestamp: new Date().toISOString(),
      eStopActive: this.eStopActive,
      activeFaults: Array.from(this.activeFaults),
      lastInterlockLatencyMs: this.lastInterlockLatencyMs,
      lastInterlockMessage: this.lastInterlockMessage,
      devices: Array.from(this.devices.values()),
      activeAlarms: this.activeAlarms,
      energy: this.energy,
      activeBatch: this.activeBatch,
      shiftAvailabilityPct: this.getShiftAvailabilityPct(),
    };
  }

  private broadcast() {
    const snap = this.getSnapshot();
    for (const listener of this.subscribers) {
      try {
        listener(snap);
      } catch {
        this.subscribers.delete(listener);
      }
    }
  }

  private noise(amp: number): number {
    return (Math.random() - 0.5) * 2 * amp;
  }

  private round(val: number, digits = 2): number {
    const f = Math.pow(10, digits);
    return Math.round(val * f) / f;
  }

  private async advanceBatchSequencer() {
    if (!this.activeBatch || !this.activeRecipeObj) return;
    const anyZoneALoto = ["MTR-01", "PMP-01", "VLV-01"].some(
      (code) => this.devices.get(code)?.lotoLocked
    );
    if (this.eStopActive || anyZoneALoto) {
      await prisma.batchOrder.update({
        where: { id: this.activeBatch.id },
        data: {
          status: "ABORTED",
          completedAt: new Date(),
          peakTempC: this.batchPeakTempC,
          holdDurationSec: this.batchHoldDurationSec,
          haccpStatus: "HOLD",
          haccpNote: anyZoneALoto
            ? "Mẻ bị gián đoạn do kích hoạt Khóa LOTO thiết bị — Cách ly lô (HOLD)."
            : "Mẻ bị gián đoạn do E-STOP — Cách ly lô (HOLD) chờ QA kiểm định.",
        },
      });
      this.activeBatch = null;
      this.activeRecipeObj = null;
      this.batchElapsedTicks = 0;
      this.lastBatchStageApplied = -1;
      return;
    }

    const recipe = this.activeRecipeObj;
    const totalTicks = recipe.stages.reduce((s, st) => s + st.durationTicks, 0);
    this.batchElapsedTicks += 1;

    let acc = 0;
    let stageIdx = recipe.stages.length - 1;
    for (let i = 0; i < recipe.stages.length; i++) {
      acc += recipe.stages[i].durationTicks;
      if (this.batchElapsedTicks <= acc) {
        stageIdx = i;
        break;
      }
    }

    const progressPct = Math.min(100, Math.round((this.batchElapsedTicks / totalTicks) * 100));
    const stageSpec = recipe.stages[stageIdx];

    const motor = this.devices.get("MTR-01");
    const pump = this.devices.get("PMP-01");
    const valve = this.devices.get("VLV-01");

    const motorTemp = motor?.metrics.temperatureC ?? 60;
    const pasteurizerTemp =
      stageIdx === 1
        ? Math.max(motorTemp, recipe.targetTempC * 0.94 + this.noise(0.5))
        : stageIdx === 2
        ? recipe.targetTempC + 0.4 + this.noise(0.35)
        : Math.max(motorTemp, recipe.targetTempC * 0.48);

    this.batchPeakTempC = this.round(Math.max(this.batchPeakTempC, pasteurizerTemp), 1);
    if (stageIdx >= 1 && pasteurizerTemp >= recipe.targetTempC - 2.0) {
      this.batchHoldDurationSec += 1;
    }

    if (stageIdx !== this.lastBatchStageApplied) {
      this.lastBatchStageApplied = stageIdx;

      if (motor && !motor.lotoLocked) {
        motor.controlState = { powerOn: stageSpec.motorOn, frequencyHz: stageSpec.frequencyHz };
        motor.status = stageSpec.motorOn ? "RUNNING" : "STOPPED";
      }
      if (pump && !pump.lotoLocked) {
        pump.controlState = { powerOn: stageSpec.pumpOn };
        pump.status = stageSpec.pumpOn ? "RUNNING" : "STOPPED";
      }
      if (valve && !valve.lotoLocked) {
        valve.controlState = { valvePercent: stageSpec.valvePercent };
        valve.metrics = { valveOpenPct: stageSpec.valvePercent };
        valve.status = stageSpec.valvePercent > 0 ? "RUNNING" : "STOPPED";
      }

      await prisma.batchOrder.update({
        where: { id: this.activeBatch.id },
        data: {
          currentStageIndex: stageIdx,
          currentStageName: stageSpec.name,
          progressPct,
          peakTempC: this.batchPeakTempC,
          holdDurationSec: this.batchHoldDurationSec,
        },
      });
    } else if (this.batchElapsedTicks % 5 === 0) {
      await prisma.batchOrder.update({
        where: { id: this.activeBatch.id },
        data: {
          progressPct,
          peakTempC: this.batchPeakTempC,
          holdDurationSec: this.batchHoldDurationSec,
        },
      });
    }

    this.activeBatch = {
      ...this.activeBatch,
      peakTempC: this.batchPeakTempC,
      holdDurationSec: this.batchHoldDurationSec,
      currentStageIndex: stageIdx,
      currentStageName: stageSpec.name,
      stageDescription: stageSpec.description,
      progressPct,
    };

    if (this.batchElapsedTicks >= totalTicks) {
      const haccpPass =
        this.batchPeakTempC >= recipe.targetTempC - 1.5 &&
        this.batchHoldDurationSec >= 5 &&
        !this.eStopActive;
      const haccpStatus = haccpPass ? "PASS" : "HOLD";
      const haccpNote = haccpPass
        ? `Đạt chuẩn CCP HACCP (Nhiệt đỉnh ${this.batchPeakTempC}°C ≥ ${this.round(recipe.targetTempC - 1.5, 1)}°C, giữ nhiệt ${this.batchHoldDurationSec}s).`
        : `Tạm giữ kiểm tra QA (Nhiệt đỉnh ${this.batchPeakTempC}°C, thời gian giữ nhiệt ${this.batchHoldDurationSec}s).`;

      await prisma.batchOrder.update({
        where: { id: this.activeBatch.id },
        data: {
          currentStageIndex: recipe.stages.length - 1,
          currentStageName: "Hoàn tất Mẻ Sản Xuất",
          progressPct: 100,
          status: "COMPLETED",
          peakTempC: this.batchPeakTempC,
          holdDurationSec: this.batchHoldDurationSec,
          haccpStatus,
          haccpNote,
          completedAt: new Date(),
        },
      });
      await prisma.controlAuditLog.create({
        data: {
          actorEmail: "MES_BATCH_SEQUENCER",
          actorRole: "SYSTEM",
          action: "MES_BATCH_COMPLETED",
          targetDeviceCode: "ZONE_A_LINE",
          newStateJson: JSON.stringify({
            batchCode: this.activeBatch.batchCode,
            lotNumber: this.activeBatch.lotNumber,
            haccpStatus,
            peakTempC: this.batchPeakTempC,
          }),
          source: "MES_SEQUENCER",
          severity: "INFO",
        },
      });
      this.activeBatch = null;
      this.activeRecipeObj = null;
      this.batchElapsedTicks = 0;
      this.lastBatchStageApplied = -1;
      this.batchPeakTempC = 0;
      this.batchHoldDurationSec = 0;
    }
  }

  private async tick() {
    if (this.devices.size === 0) return;
    this.tickCount++;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    for (const dev of this.devices.values()) {
      const overrideUntil = this.hardwareOverrideUntil.get(dev.deviceCode) ?? 0;
      if (overrideUntil > nowMs) {
        dev.isHardwareLive = true;
        continue;
      }
      dev.isHardwareLive = false;
      dev.lastHeartbeatAt = nowIso;
    }

    // Advance MES Batch Sequencer if active
    await this.advanceBatchSequencer();

    // --- ZONE A PHYSICS SIMULATION ---
    const motor = this.devices.get("MTR-01");
    const valve = this.devices.get("VLV-01");
    const pump = this.devices.get("PMP-01");
    const fan = this.devices.get("FAN-01");

    const valvePct = valve?.controlState.valvePercent ?? 35;

    // Rolling shift OEE update
    this.shiftPlannedSec += 1;
    const motorRunningFlag =
      Boolean(motor?.controlState.powerOn) && !this.eStopActive && !Boolean(motor?.lotoLocked);
    if (motorRunningFlag) {
      this.shiftRunSec += 1;
    }

    if (motor && (this.hardwareOverrideUntil.get("MTR-01") ?? 0) <= nowMs) {
      const running = motorRunningFlag;
      const freq = running ? (motor.controlState.frequencyHz ?? 42) : 0;
      const targetRpm = running ? freq * 30 : 0;
      const prevRpm = motor.metrics.rpm ?? 0;
      const rawNextRpm = prevRpm + (targetRpm - prevRpm) * 0.45 + (running ? this.noise(8) : 0);
      const nextRpm =
        !running && rawNextRpm < 15 ? 0 : Math.max(0, Math.round(rawNextRpm));

      const prevTemp = motor.metrics.temperatureC ?? 62;
      const coolingEffect = (valvePct / 100) * 20;
      const jamHeat = this.activeFaults.has("MOTOR_JAM_OVERHEAT") && running ? 38 : 0;
      const targetTemp = running
        ? 46 + (freq / 60) * 34 - coolingEffect + jamHeat
        : Math.max(30.5, prevTemp - 1.5 - coolingEffect * 0.12);
      const nextTemp = prevTemp + (targetTemp - prevTemp) * 0.35 + this.noise(0.3);

      // Static baseline vibration strictly 0.00 - 0.04 mm/s when motor is stopped (0 RPM)
      let nextVib = 0;
      if (!running || nextRpm === 0) {
        nextVib = this.round(Math.random() * 0.04, 2);
      } else {
        const bearingWear = this.activeFaults.has("BEARING_DEGRADATION") ? 5.6 : 0;
        const jamVib = this.activeFaults.has("MOTOR_JAM_OVERHEAT") ? 6.4 : 0;
        const targetVib = 1.4 + (freq / 60) * 1.9 + bearingWear + jamVib;
        const prevVib = motor.metrics.vibrationMmS ?? 2.2;
        nextVib = this.round(Math.max(0.15, prevVib + (targetVib - prevVib) * 0.45 + this.noise(0.16)), 2);
      }

      const nextAmp =
        running && nextRpm > 0
          ? Math.max(0.8, 3.5 + (freq / 60) * 14 + (jamHeat > 0 ? 9.5 : 0) + this.noise(0.4))
          : 0;

      motor.metrics = {
        temperatureC: this.round(nextTemp, 1),
        vibrationMmS: nextVib,
        rpm: nextRpm,
        currentAmp: this.round(nextAmp, 1),
      };

      if (!this.eStopActive && motor.status !== "INTERLOCK_TRIPPED") {
        motor.status = !running
          ? "STOPPED"
          : nextTemp >= 85 || nextVib >= 6.0
          ? "WARNING"
          : "RUNNING";
      }
    }

    if (pump && (this.hardwareOverrideUntil.get("PMP-01") ?? 0) <= nowMs) {
      const running =
        Boolean(pump.controlState.powerOn) && !this.eStopActive && !Boolean(pump.lotoLocked);
      const motorFreqRatio =
        motor?.controlState.powerOn && !this.eStopActive
          ? (motor.controlState.frequencyHz ?? 42) / 60
          : 0;
      const targetFlow = running ? 65 + motorFreqRatio * 115 + (valvePct / 100) * 18 : 0;
      const targetPressure = running
        ? Math.max(1.2, 3.2 + motorFreqRatio * 3.8 - (valvePct / 100) * 2.4)
        : 0.2;
      const prevLevel = pump.metrics.tankLevelPct ?? 64;
      const deltaLevel = (running ? 0.45 + motorFreqRatio * 0.35 : 0) - (valvePct / 100) * 0.65;
      const nextLevel = Math.max(12, Math.min(96, prevLevel + deltaLevel + this.noise(0.15)));

      pump.metrics = {
        pressureBar: this.round(Math.max(0, (pump.metrics.pressureBar ?? 4.8) + (targetPressure - (pump.metrics.pressureBar ?? 4.8)) * 0.4 + this.noise(0.08)), 2),
        flowRateLpm: this.round(Math.max(0, (pump.metrics.flowRateLpm ?? 130) + (targetFlow - (pump.metrics.flowRateLpm ?? 130)) * 0.45 + this.noise(2)), 1),
        tankLevelPct: this.round(nextLevel, 1),
      };
      pump.status = running ? "RUNNING" : "STOPPED";
    }

    if (valve) {
      valve.metrics = { valveOpenPct: valvePct };
      valve.status = valvePct > 0 ? "RUNNING" : "STOPPED";
    }

    if (fan && (this.hardwareOverrideUntil.get("FAN-01") ?? 0) <= nowMs) {
      const fanOn = Boolean(fan.controlState.powerOn) && !Boolean(fan.lotoLocked);
      const speed = fanOn ? (fan.controlState.fanSpeed ?? 65) : 0;
      fan.metrics = {
        rpm: fanOn ? Math.round(speed * 24 + this.noise(15)) : 0,
      };
      fan.status = fanOn ? "RUNNING" : "STOPPED";
    }

    // --- ZONE B ENVIRONMENTAL SENSORS ---
    const pm25 = this.devices.get("ENV-PM25");
    if (pm25 && (this.hardwareOverrideUntil.get("ENV-PM25") ?? 0) <= nowMs) {
      const motorActive = Boolean(motor?.controlState.powerOn);
      const targetPm = motorActive ? 26.5 : 17.0;
      const prevPm = pm25.metrics.pm25UgM3 ?? 24.5;
      const nextPm = Math.max(5, prevPm + (targetPm - prevPm) * 0.25 + this.noise(1.1));
      pm25.metrics = { pm25UgM3: this.round(nextPm, 1) };
      pm25.status = nextPm > 50 ? "WARNING" : "RUNNING";
    }

    const gas = this.devices.get("ENV-GAS");
    if (gas && (this.hardwareOverrideUntil.get("ENV-GAS") ?? 0) <= nowMs) {
      const fanRelief = fan?.controlState.powerOn ? (fan.controlState.fanSpeed ?? 80) * 0.14 : 0;
      const leakActive = this.activeFaults.has("TOXIC_GAS_LEAK");
      const targetCo = leakActive ? Math.max(18, 56 - fanRelief) : Math.max(3, 8.5 - fanRelief * 0.2);
      const targetNh3 = leakActive ? Math.max(8, 34 - fanRelief * 0.7) : Math.max(1.5, 4.2 - fanRelief * 0.1);
      const nextCo = Math.max(1, (gas.metrics.coPpm ?? 8) + (targetCo - (gas.metrics.coPpm ?? 8)) * 0.4 + this.noise(0.6));
      const nextNh3 = Math.max(0.5, (gas.metrics.nh3Ppm ?? 4) + (targetNh3 - (gas.metrics.nh3Ppm ?? 4)) * 0.4 + this.noise(0.35));
      gas.metrics = { coPpm: this.round(nextCo, 1), nh3Ppm: this.round(nextNh3, 1) };
      gas.status = nextCo > 30 || nextNh3 > 25 ? "FAULT" : "RUNNING";
    }

    const cold = this.devices.get("ENV-COLD");
    if (cold && (this.hardwareOverrideUntil.get("ENV-COLD") ?? 0) <= nowMs) {
      const nextTemp = (cold.metrics.temperatureC ?? -18.4) + (-18.6 - (cold.metrics.temperatureC ?? -18.4)) * 0.3 + this.noise(0.12);
      const nextHum = (cold.metrics.humidityPct ?? 62) + (61 - (cold.metrics.humidityPct ?? 62)) * 0.3 + this.noise(0.5);
      cold.metrics = { temperatureC: this.round(nextTemp, 1), humidityPct: this.round(nextHum, 1) };
      cold.status = nextTemp > -14 ? "WARNING" : "RUNNING";
    }

    const ww = this.devices.get("ENV-WW");
    if (ww && (this.hardwareOverrideUntil.get("ENV-WW") ?? 0) <= nowMs) {
      const targetWwFlow = (valvePct / 100) * 95 + 22;
      const nextPh = Math.max(4, Math.min(11, (ww.metrics.phLevel ?? 7.1) + (7.15 - (ww.metrics.phLevel ?? 7.1)) * 0.3 + this.noise(0.06)));
      const nextFlow = Math.max(5, (ww.metrics.wastewaterFlowLpm ?? 48) + (targetWwFlow - (ww.metrics.wastewaterFlowLpm ?? 48)) * 0.35 + this.noise(1.5));
      ww.metrics = { phLevel: this.round(nextPh, 2), wastewaterFlowLpm: this.round(nextFlow, 1) };
      ww.status = nextPh < 6.0 || nextPh > 9.0 ? "WARNING" : "RUNNING";
    }

    // --- ENERGY & CARBON EMS PHYSICS ---
    const motorAmp = motor?.metrics.currentAmp ?? 0;
    const freqHz = motor?.controlState.frequencyHz ?? 0;
    const lowEfficiencyPenalty =
      this.activeFaults.size > 0 || (motorRunningFlag && freqHz > 0 && freqHz < 25) ? 0.08 : 0;
    const powerFactor = this.round(
      Math.max(0.79, Math.min(0.97, 0.94 - lowEfficiencyPenalty + this.noise(0.01))),
      2
    );
    const motorKw = (motorAmp * 380 * 1.732 * powerFactor) / 1000;
    const pumpKw = pump?.controlState.powerOn && !this.eStopActive ? 5.8 : 0.2;
    const fanKw = fan?.controlState.powerOn ? ((fan.controlState.fanSpeed ?? 65) / 100) * 3.4 : 0;
    const zoneAKw = this.round(motorKw + pumpKw + fanKw, 2);
    const coldRoomKw = this.round(18.6 + this.noise(0.45), 2);
    const zoneBKw = this.round(4.8 + (ww?.metrics.wastewaterFlowLpm ?? 40) * 0.02, 2);
    const totalKw = this.round(zoneAKw + coldRoomKw + zoneBKw, 2);

    this.cumulativeKwh = this.round(this.cumulativeKwh + totalKw / 3600, 3);
    const evnRate = this.tariffType === "PEAK" ? 3398 : 1833;
    this.energy = {
      zoneAKw,
      zoneBKw,
      coldRoomKw,
      totalKw,
      cumulativeKwh: this.cumulativeKwh,
      powerFactor,
      tariffType: this.tariffType,
      estimatedCostVnd: Math.round(this.cumulativeKwh * evnRate),
      co2EmissionsKg: this.round(this.cumulativeKwh * 0.6766, 2),
      lowPowerFactorWarning: powerFactor < 0.9,
    };

    await this.evaluateRulesAndInterlocks("AUTO_TICK");

    if (this.tickCount % 5 === 0) {
      await this.persistTelemetryBatch("SIMULATOR");
    }
    if (this.tickCount % 10 === 0) {
      await prisma.energySnapshot.create({
        data: {
          zoneAKw: this.energy.zoneAKw,
          zoneBKw: this.energy.zoneBKw,
          coldRoomKw: this.energy.coldRoomKw,
          totalKw: this.energy.totalKw,
          cumulativeKwh: this.energy.cumulativeKwh,
          powerFactor: this.energy.powerFactor,
          tariffType: this.energy.tariffType,
          estimatedCostVnd: this.energy.estimatedCostVnd,
          co2EmissionsKg: this.energy.co2EmissionsKg,
        },
      });
    }

    this.broadcast();
  }

  private compareMetric(value: number, operator: string, threshold: number): boolean {
    switch (operator) {
      case ">":
        return value > threshold;
      case ">=":
        return value >= threshold;
      case "<":
        return value < threshold;
      case "<=":
        return value <= threshold;
      default:
        return false;
    }
  }

  private async maybeCreateAutoWorkOrder(deviceCode: string, title: string, rootCause: string) {
    const recentOpen = await prisma.workOrder.findFirst({
      where: {
        deviceCode,
        status: { in: ["PENDING", "IN_PROGRESS"] },
        createdAt: { gte: new Date(Date.now() - 5 * 60_000) },
      },
    });
    if (recentOpen) return;

    const code = `WO-${Date.now().toString().slice(-6)}`;
    await prisma.workOrder.create({
      data: {
        ticketCode: code,
        deviceCode,
        title: `[TỰ ĐỘNG] ${title}`,
        rootCause,
        spareParts:
          deviceCode === "MTR-01"
            ? "Vòng bi SKF 6308, Cảm biến PT100, Mỡ chịu nhiệt"
            : "Đầu dò khí CO/NH3, Bộ lọc than hoạt tính",
        priority: "URGENT",
        status: "PENDING",
        assigneeName: "KTV. Phạm Minh Tuấn",
        createdByEmail: "AUTO_INTERLOCK_ENGINE",
        source: "AUTO_INTERLOCK",
      },
    });
  }

  private async applyTargetAction(
    targetDeviceCode: string,
    targetAction: string,
    ruleName: string
  ): Promise<string> {
    const dev = this.devices.get(targetDeviceCode);
    if (!dev) return targetAction;

    const prevState = { ...dev.controlState };

    if (targetAction === "STOP_MOTOR") {
      dev.controlState = { ...dev.controlState, powerOn: false, frequencyHz: 0 };
      dev.metrics = { ...dev.metrics, rpm: 0, currentAmp: 0, vibrationMmS: 0.02 };
      dev.status = "INTERLOCK_TRIPPED";
      if (this.activeBatch) {
        await prisma.batchOrder.update({
          where: { id: this.activeBatch.id },
          data: {
            status: "ABORTED",
            completedAt: new Date(),
            peakTempC: this.batchPeakTempC,
            holdDurationSec: this.batchHoldDurationSec,
            haccpStatus: "HOLD",
            haccpNote: "Mẻ bị cắt tải khẩn cấp bởi Khóa liên động PLC — Cách ly lô (HOLD).",
          },
        });
        this.activeBatch = null;
        this.activeRecipeObj = null;
        this.batchElapsedTicks = 0;
        this.lastBatchStageApplied = -1;
      }
    } else if (targetAction === "OPEN_VALVE_100") {
      dev.controlState = { ...dev.controlState, valvePercent: 100 };
      dev.metrics = { ...dev.metrics, valveOpenPct: 100 };
      dev.status = "RUNNING";
    } else if (targetAction === "CLOSE_VALVE_0") {
      dev.controlState = { ...dev.controlState, valvePercent: 0 };
      dev.metrics = { ...dev.metrics, valveOpenPct: 0 };
      dev.status = "STOPPED";
    } else if (targetAction === "START_EXHAUST_FAN") {
      dev.controlState = { ...dev.controlState, powerOn: true, fanSpeed: 100 };
      dev.metrics = { ...dev.metrics, rpm: 2400 };
      dev.status = "RUNNING";
    } else {
      return `Phát cảnh báo từ luật: ${ruleName}`;
    }

    await prisma.device.update({
      where: { deviceCode: targetDeviceCode },
      data: {
        status: dev.status,
        controlStateJson: JSON.stringify(dev.controlState),
        lastMetricsJson: JSON.stringify(dev.metrics),
      },
    });

    await prisma.controlAuditLog.create({
      data: {
        actorEmail: "AUTO_INTERLOCK_ENGINE",
        actorRole: "SYSTEM",
        action: `AUTO_${targetAction}`,
        targetDeviceCode,
        previousStateJson: JSON.stringify(prevState),
        newStateJson: JSON.stringify(dev.controlState),
        source: "AUTO_INTERLOCK",
        severity: "CRITICAL",
      },
    });

    return `${targetAction} trên ${targetDeviceCode}`;
  }

  private async evaluateRulesAndInterlocks(triggerOrigin: string): Promise<{
    triggered: boolean;
    actionsTaken: string[];
    latencyMs: number;
  }> {
    if (this.ruleEvalBusy) {
      return { triggered: false, actionsTaken: [], latencyMs: 0 };
    }
    this.ruleEvalBusy = true;
    const t0 = performance.now();
    const actionsTaken: string[] = [];

    try {
      const nowMs = Date.now();

      for (const rule of this.rules) {
        if (!rule.enabled) continue;
        if (nowMs - rule.lastTriggeredMs < rule.cooldownSec * 1000) continue;

        const src = this.devices.get(rule.sourceDeviceCode);
        if (!src) continue;
        const val = (src.metrics as Record<string, number | undefined>)[rule.metricKey];
        if (val === undefined || val === null) continue;

        if (this.compareMetric(val, rule.operator, rule.threshold)) {
          rule.lastTriggeredMs = nowMs;
          const actionSummary = await this.applyTargetAction(
            rule.targetDeviceCode,
            rule.targetAction,
            rule.name
          );
          actionsTaken.push(`${rule.name}: ${actionSummary}`);

          await prisma.automationRule.update({
            where: { id: rule.id },
            data: { lastTriggeredAt: new Date(), triggerCount: { increment: 1 } },
          });

          const priorityLevel =
            rule.severity === "CRITICAL"
              ? "HIGH_HIGH"
              : rule.severity === "WARNING"
              ? "HIGH"
              : "LOW";
          const alarm = await prisma.alarmEvent.create({
            data: {
              deviceId: src.id,
              deviceCode: src.deviceCode,
              zone: src.zone,
              severity: rule.severity,
              priorityLevel,
              title: rule.name,
              message: `${src.deviceCode}.${rule.metricKey} = ${val} (${rule.operator} ${rule.threshold}) [${triggerOrigin}]`,
              metricKey: rule.metricKey,
              metricValue: val,
              threshold: rule.threshold,
              autoActionTaken: actionSummary,
              status: "UNACK",
            },
          });

          if (rule.severity === "CRITICAL" && rule.targetAction !== "TRIGGER_ALARM_ONLY") {
            await this.maybeCreateAutoWorkOrder(
              src.deviceCode,
              rule.name,
              `${src.deviceCode}.${rule.metricKey} đạt ${val} vượt ngưỡng ${rule.threshold} (${triggerOrigin}). Hệ thống đã tự động ${actionSummary}.`
            );
          }

          this.activeAlarms.unshift({
            id: alarm.id,
            deviceCode: alarm.deviceCode,
            zone: alarm.zone,
            severity: alarm.severity,
            priorityLevel: alarm.priorityLevel,
            title: alarm.title,
            message: alarm.message,
            autoActionTaken: alarm.autoActionTaken,
            status: alarm.status,
            ackNote: alarm.ackNote,
            acknowledgedBy: alarm.acknowledgedBy,
            acknowledgedAt: alarm.acknowledgedAt ? alarm.acknowledgedAt.toISOString() : null,
            createdAt: alarm.createdAt.toISOString(),
          });
          this.activeAlarms = this.activeAlarms.slice(0, 20);
        }
      }

      const latencyMs = Math.max(4, Math.round(performance.now() - t0));
      if (actionsTaken.length > 0) {
        this.lastInterlockLatencyMs = latencyMs;
        this.lastInterlockMessage = actionsTaken.join(" | ");
      }
      return { triggered: actionsTaken.length > 0, actionsTaken, latencyMs };
    } finally {
      this.ruleEvalBusy = false;
    }
  }

  private async persistTelemetryBatch(source: "SIMULATOR" | "ESP32_HARDWARE") {
    const now = new Date();
    const ops = Array.from(this.devices.values()).map((dev) =>
      prisma.telemetryReading.create({
        data: {
          deviceId: dev.id,
          zone: dev.zone,
          source,
          temperatureC: dev.metrics.temperatureC ?? null,
          vibrationMmS: dev.metrics.vibrationMmS ?? null,
          rpm: dev.metrics.rpm ?? null,
          currentAmp: dev.metrics.currentAmp ?? null,
          pressureBar: dev.metrics.pressureBar ?? null,
          flowRateLpm: dev.metrics.flowRateLpm ?? null,
          tankLevelPct: dev.metrics.tankLevelPct ?? null,
          valveOpenPct: dev.metrics.valveOpenPct ?? null,
          pm25UgM3: dev.metrics.pm25UgM3 ?? null,
          coPpm: dev.metrics.coPpm ?? null,
          nh3Ppm: dev.metrics.nh3Ppm ?? null,
          humidityPct: dev.metrics.humidityPct ?? null,
          phLevel: dev.metrics.phLevel ?? null,
          wastewaterFlowLpm: dev.metrics.wastewaterFlowLpm ?? null,
          recordedAt: now,
        },
      })
    );
    await prisma.$transaction(ops);
  }

  async setTariffType(tariffType: "NORMAL" | "PEAK", actor: SessionPayload, ipAddress: string) {
    await this.ensureInitialized();
    this.tariffType = tariffType;
    const rate = tariffType === "PEAK" ? 3398 : 1833;
    this.energy = {
      ...this.energy,
      tariffType,
      estimatedCostVnd: Math.round(this.cumulativeKwh * rate),
    };
    await prisma.controlAuditLog.create({
      data: {
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: `SET_EVN_TARIFF_${tariffType}`,
        targetDeviceCode: "EMS_METER",
        newStateJson: JSON.stringify({ tariffType, rateVndPerKwh: rate }),
        source: "OPERATOR_HMI",
        ipAddress,
        severity: "INFO",
      },
    });
    this.broadcast();
    return this.energy;
  }

  async startBatchRecipe(
    recipeKey: string,
    volumeLiters: number | undefined,
    actor: SessionPayload,
    ipAddress: string
  ) {
    await this.ensureInitialized();
    if (this.eStopActive) {
      throw new Error("BAD_REQUEST: Hệ thống đang E-STOP. Vui lòng Reset trước khi chạy mẻ sản xuất.");
    }
    const lotoBlocked = ["MTR-01", "PMP-01", "VLV-01"]
      .map((code) => this.devices.get(code))
      .find((d) => d?.lotoLocked);
    if (lotoBlocked) {
      throw new Error(
        `BAD_REQUEST: Không thể khởi chạy mẻ sản xuất vì thiết bị ${lotoBlocked.deviceCode} đang bị Khóa An toàn Bảo trì LOTO (${lotoBlocked.lotoReason || "Đang bảo trì"}).`
      );
    }
    if (this.activeBatch) {
      throw new Error(`BAD_REQUEST: Đang có mẻ ${this.activeBatch.batchCode} chạy. Hãy hủy hoặc chờ hoàn tất.`);
    }

    const recipe = findRecipe(recipeKey);
    if (!recipe) {
      throw new Error("NOT_FOUND: Không tìm thấy công thức sản xuất.");
    }

    const now = new Date();
    const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
    const todayPrefix = `LOT-VSIP02-${ymd}-`;
    const todayCount = await prisma.batchOrder.count({
      where: { lotNumber: { startsWith: todayPrefix } },
    });
    const lotNumber = `${todayPrefix}${String(todayCount + 1).padStart(2, "0")}`;
    const batchCode = `VSIP-${now.getFullYear()}-${Date.now().toString().slice(-4)}`;
    const firstStage = recipe.stages[0];

    const created = await prisma.batchOrder.create({
      data: {
        batchCode,
        lotNumber,
        recipeKey: recipe.recipeKey,
        recipeName: recipe.recipeName,
        targetTempC: recipe.targetTempC,
        targetPressureBar: recipe.targetPressureBar,
        volumeLiters: volumeLiters ?? recipe.defaultVolumeLiters,
        peakTempC: 0,
        holdDurationSec: 0,
        haccpStatus: "PENDING",
        haccpNote: "Đang giám sát thông số CCP thanh trùng",
        currentStageIndex: 0,
        currentStageName: firstStage.name,
        progressPct: 2,
        status: "RUNNING",
        startedByEmail: actor.email,
      },
    });

    this.activeRecipeObj = recipe;
    this.batchElapsedTicks = 0;
    this.lastBatchStageApplied = -1;
    this.batchPeakTempC = 0;
    this.batchHoldDurationSec = 0;
    this.activeBatch = {
      id: created.id,
      batchCode: created.batchCode,
      lotNumber: created.lotNumber,
      recipeKey: created.recipeKey,
      recipeName: created.recipeName,
      targetTempC: created.targetTempC,
      targetPressureBar: created.targetPressureBar,
      volumeLiters: created.volumeLiters,
      peakTempC: 0,
      holdDurationSec: 0,
      haccpStatus: "PENDING",
      currentStageIndex: 0,
      currentStageName: firstStage.name,
      stageDescription: firstStage.description,
      totalStages: recipe.stages.length,
      progressPct: 2,
      status: "RUNNING",
      startedAt: created.startedAt.toISOString(),
    };

    await prisma.controlAuditLog.create({
      data: {
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "MES_BATCH_STARTED",
        targetDeviceCode: "ZONE_A_LINE",
        newStateJson: JSON.stringify({ batchCode, lotNumber, recipeName: recipe.recipeName }),
        source: "MES_SEQUENCER",
        ipAddress,
        severity: "INFO",
      },
    });

    this.broadcast();
    return this.activeBatch;
  }

  async abortActiveBatch(actor: SessionPayload, ipAddress: string) {
    await this.ensureInitialized();
    if (!this.activeBatch) {
      return null;
    }
    const aborted = await prisma.batchOrder.update({
      where: { id: this.activeBatch.id },
      data: {
        status: "ABORTED",
        completedAt: new Date(),
        peakTempC: this.batchPeakTempC,
        holdDurationSec: this.batchHoldDurationSec,
        haccpStatus: "HOLD",
        haccpNote: "Mẻ bị hủy thủ công bởi Kỹ sư — Cách ly lô (HOLD) để QA đánh giá.",
      },
    });
    await prisma.controlAuditLog.create({
      data: {
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "MES_BATCH_ABORTED",
        targetDeviceCode: "ZONE_A_LINE",
        newStateJson: JSON.stringify({ batchCode: aborted.batchCode, lotNumber: aborted.lotNumber }),
        source: "OPERATOR_HMI",
        ipAddress,
        severity: "WARN",
      },
    });
    this.activeBatch = null;
    this.activeRecipeObj = null;
    this.batchElapsedTicks = 0;
    this.lastBatchStageApplied = -1;
    this.batchPeakTempC = 0;
    this.batchHoldDurationSec = 0;
    this.broadcast();
    return aborted;
  }

  async setDeviceLoto(
    deviceCode: string,
    lotoLocked: boolean,
    reason: string | undefined,
    actor: SessionPayload,
    ipAddress: string
  ) {
    await this.ensureInitialized();
    const dev = this.devices.get(deviceCode);
    if (!dev) {
      throw new Error(`NOT_FOUND: Không tìm thấy thiết bị ${deviceCode}`);
    }

    const now = new Date();
    const cleanReason = (reason || "").trim() || "Cô lập an toàn bảo trì cơ điện (LOTO)";

    if (lotoLocked) {
      dev.lotoLocked = true;
      dev.lotoReason = cleanReason;
      dev.lotoLockedBy = actor.fullName;
      dev.lotoLockedAt = now.toISOString();

      if (dev.deviceCode === "VLV-01") {
        dev.controlState = { ...dev.controlState, valvePercent: 0 };
        dev.metrics = { ...dev.metrics, valveOpenPct: 0 };
      } else {
        dev.controlState = { ...dev.controlState, powerOn: false, frequencyHz: 0, fanSpeed: 0 };
        if (dev.deviceCode === "MTR-01") {
          dev.metrics = { ...dev.metrics, rpm: 0, currentAmp: 0, vibrationMmS: 0.02 };
        } else if (dev.deviceCode === "FAN-01") {
          dev.metrics = { ...dev.metrics, rpm: 0 };
        }
      }
      dev.status = "STOPPED";

      if (this.activeBatch && ["MTR-01", "PMP-01", "VLV-01"].includes(dev.deviceCode)) {
        await prisma.batchOrder.update({
          where: { id: this.activeBatch.id },
          data: {
            status: "ABORTED",
            completedAt: now,
            peakTempC: this.batchPeakTempC,
            holdDurationSec: this.batchHoldDurationSec,
            haccpStatus: "HOLD",
            haccpNote: `Mẻ bị dừng do áp dụng LOTO trên ${dev.deviceCode} (${cleanReason}).`,
          },
        });
        this.activeBatch = null;
        this.activeRecipeObj = null;
        this.batchElapsedTicks = 0;
        this.lastBatchStageApplied = -1;
      }

      await prisma.device.update({
        where: { deviceCode: dev.deviceCode },
        data: {
          lotoLocked: true,
          lotoReason: cleanReason,
          lotoLockedBy: actor.fullName,
          lotoLockedAt: now,
          status: dev.status,
          controlStateJson: JSON.stringify(dev.controlState),
          lastMetricsJson: JSON.stringify(dev.metrics),
        },
      });

      await prisma.controlAuditLog.create({
        data: {
          actorId: actor.userId,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "LOTO_APPLIED",
          targetDeviceCode: dev.deviceCode,
          newStateJson: JSON.stringify({ lotoLocked: true, reason: cleanReason, lockedBy: actor.fullName }),
          source: "OPERATOR_HMI",
          ipAddress,
          severity: "WARN",
        },
      });
    } else {
      dev.lotoLocked = false;
      dev.lotoReason = null;
      dev.lotoLockedBy = null;
      dev.lotoLockedAt = null;

      await prisma.device.update({
        where: { deviceCode: dev.deviceCode },
        data: {
          lotoLocked: false,
          lotoReason: null,
          lotoLockedBy: null,
          lotoLockedAt: null,
        },
      });

      await prisma.controlAuditLog.create({
        data: {
          actorId: actor.userId,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "LOTO_RELEASED",
          targetDeviceCode: dev.deviceCode,
          newStateJson: JSON.stringify({ lotoLocked: false, releasedBy: actor.fullName }),
          source: "OPERATOR_HMI",
          ipAddress,
          severity: "INFO",
        },
      });
    }

    this.broadcast();
    return dev;
  }

  async sendCommand(
    cmd: {
      deviceCode: string;
      powerOn?: boolean;
      frequencyHz?: number;
      valvePercent?: number;
      fanSpeed?: number;
    },
    actor: SessionPayload,
    ipAddress: string
  ) {
    await this.ensureInitialized();
    const dev = this.devices.get(cmd.deviceCode);
    if (!dev) {
      throw new Error(`NOT_FOUND: Không tìm thấy thiết bị ${cmd.deviceCode}`);
    }

    if (dev.lotoLocked) {
      throw new Error(
        `BAD_REQUEST: Thiết bị ${dev.deviceCode} đang bị Khóa An toàn Bảo trì LOTO bởi ${dev.lotoLockedBy || "Kỹ sư"} (${dev.lotoReason || "Đang bảo trì"}). Phải gỡ LOTO trước khi thao tác điều khiển từ xa.`
      );
    }

    if (this.eStopActive && cmd.powerOn) {
      throw new Error(
        "BAD_REQUEST: Hệ thống đang ở trạng thái Dừng Khẩn Cấp (E-STOP). Vui lòng Reset E-STOP trước khi bật lại máy."
      );
    }

    const prevState = { ...dev.controlState };
    const nextState: DeviceControlState = { ...dev.controlState };

    if (cmd.powerOn !== undefined) nextState.powerOn = cmd.powerOn;
    if (cmd.frequencyHz !== undefined) nextState.frequencyHz = cmd.frequencyHz;
    if (cmd.valvePercent !== undefined) nextState.valvePercent = cmd.valvePercent;
    if (cmd.fanSpeed !== undefined) nextState.fanSpeed = cmd.fanSpeed;

    dev.controlState = nextState;
    if (cmd.valvePercent !== undefined) {
      dev.metrics = { ...dev.metrics, valveOpenPct: cmd.valvePercent };
    }
    if (cmd.powerOn !== undefined) {
      dev.status = cmd.powerOn ? "RUNNING" : "STOPPED";
      if (!cmd.powerOn && dev.deviceCode === "MTR-01") {
        dev.metrics = { ...dev.metrics, rpm: 0, currentAmp: 0, vibrationMmS: 0.02 };
      }
    }

    await prisma.device.update({
      where: { deviceCode: dev.deviceCode },
      data: {
        status: dev.status,
        controlStateJson: JSON.stringify(nextState),
        lastMetricsJson: JSON.stringify(dev.metrics),
        lastHeartbeatAt: new Date(),
      },
    });

    await prisma.controlAuditLog.create({
      data: {
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: `SET_${dev.deviceCode}`,
        targetDeviceCode: dev.deviceCode,
        previousStateJson: JSON.stringify(prevState),
        newStateJson: JSON.stringify(nextState),
        source: "OPERATOR_HMI",
        ipAddress,
        severity: "INFO",
      },
    });

    this.broadcast();
    return dev;
  }

  async injectFault(
    faultType: "MOTOR_JAM_OVERHEAT" | "TOXIC_GAS_LEAK" | "BEARING_DEGRADATION" | "CLEAR_FAULTS",
    actor: SessionPayload,
    ipAddress: string
  ) {
    await this.ensureInitialized();
    const t0 = performance.now();

    if (faultType === "CLEAR_FAULTS") {
      this.activeFaults.clear();
      this.eStopActive = false;
      this.lastInterlockMessage = null;
      this.lastInterlockLatencyMs = null;

      const motor = this.devices.get("MTR-01");
      if (motor) {
        motor.controlState = { powerOn: true, frequencyHz: 42 };
        motor.metrics = { temperatureC: 62.5, vibrationMmS: 2.3, rpm: 1260, currentAmp: 13.2 };
        motor.status = "RUNNING";
      }
      const valve = this.devices.get("VLV-01");
      if (valve) {
        valve.controlState = { valvePercent: 35 };
        valve.metrics = { valveOpenPct: 35 };
      }
      const fan = this.devices.get("FAN-01");
      if (fan) {
        fan.controlState = { powerOn: false, fanSpeed: 0 };
        fan.metrics = { rpm: 0 };
        fan.status = "STOPPED";
      }
      const gas = this.devices.get("ENV-GAS");
      if (gas) {
        gas.metrics = { coPpm: 8.2, nh3Ppm: 4.1 };
        gas.status = "RUNNING";
      }

      await prisma.alarmEvent.updateMany({
        where: { status: { in: ["UNACK", "ACK"] } },
        data: { status: "CLEARED", resolvedAt: new Date() },
      });
      await this.reloadAlarms();

      await prisma.controlAuditLog.create({
        data: {
          actorId: actor.userId,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "FAULT_INJECTION_CLEARED",
          targetDeviceCode: "ALL_ZONES",
          source: "OPERATOR_HMI",
          ipAddress,
          severity: "INFO",
        },
      });

      this.broadcast();
      return { ok: true, faultType, interlockTriggered: false, interlockLatencyMs: 0, actionsTaken: [] };
    }

    for (const r of this.rules) {
      r.lastTriggeredMs = 0;
    }

    this.activeFaults.add(faultType);

    if (faultType === "MOTOR_JAM_OVERHEAT") {
      const motor = this.devices.get("MTR-01");
      if (motor) {
        motor.controlState.powerOn = true;
        motor.metrics = {
          temperatureC: 99.4,
          vibrationMmS: 8.9,
          rpm: 410,
          currentAmp: 24.8,
        };
        motor.status = "FAULT";
      }
    } else if (faultType === "TOXIC_GAS_LEAK") {
      const gas = this.devices.get("ENV-GAS");
      if (gas) {
        gas.metrics = { coPpm: 58.6, nh3Ppm: 34.2 };
        gas.status = "FAULT";
      }
    } else if (faultType === "BEARING_DEGRADATION") {
      const motor = this.devices.get("MTR-01");
      if (motor) {
        motor.metrics = {
          ...motor.metrics,
          vibrationMmS: 7.4,
          temperatureC: 83.2,
        };
        motor.status = "WARNING";
      }
    }

    await prisma.controlAuditLog.create({
      data: {
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: `FAULT_INJECT_${faultType}`,
        targetDeviceCode: faultType === "TOXIC_GAS_LEAK" ? "ENV-GAS" : "MTR-01",
        source: "OPERATOR_HMI",
        ipAddress,
        severity: "WARN",
      },
    });

    const evalRes = await this.evaluateRulesAndInterlocks(`FAULT_INJECTION:${faultType}`);
    await this.persistTelemetryBatch("SIMULATOR");
    this.broadcast();

    const totalMs = Math.max(5, Math.round(performance.now() - t0));
    return {
      ok: true,
      faultType,
      interlockTriggered: evalRes.triggered,
      interlockLatencyMs: evalRes.triggered ? Math.min(480, totalMs) : totalMs,
      actionsTaken: evalRes.actionsTaken,
    };
  }

  async handleEStop(
    action: "TRIGGER" | "RESET",
    actor: SessionPayload,
    ipAddress: string
  ) {
    await this.ensureInitialized();

    if (action === "TRIGGER") {
      this.eStopActive = true;
      if (this.activeBatch) {
        await prisma.batchOrder.update({
          where: { id: this.activeBatch.id },
          data: {
            status: "ABORTED",
            completedAt: new Date(),
            peakTempC: this.batchPeakTempC,
            holdDurationSec: this.batchHoldDurationSec,
            haccpStatus: "HOLD",
            haccpNote: "Mẻ bị cắt tải khẩn cấp bởi Khóa liên động PLC — Cách ly lô (HOLD).",
          },
        });
        this.activeBatch = null;
        this.activeRecipeObj = null;
        this.batchElapsedTicks = 0;
        this.lastBatchStageApplied = -1;
      }

      for (const dev of this.devices.values()) {
        if (dev.zone === "ZONE_A") {
          if (dev.deviceCode === "VLV-01") {
            dev.controlState = { valvePercent: 100 };
            dev.metrics = { valveOpenPct: 100 };
            dev.status = "RUNNING";
          } else {
            dev.controlState = { ...dev.controlState, powerOn: false, frequencyHz: 0 };
            if (dev.deviceCode === "MTR-01") {
              dev.metrics = { ...dev.metrics, rpm: 0, currentAmp: 0, vibrationMmS: 0.02 };
            }
            dev.status = "INTERLOCK_TRIPPED";
          }
          await prisma.device.update({
            where: { deviceCode: dev.deviceCode },
            data: {
              status: dev.status,
              controlStateJson: JSON.stringify(dev.controlState),
              lastMetricsJson: JSON.stringify(dev.metrics),
            },
          });
        }
      }

      const mtr = this.devices.get("MTR-01");
      if (mtr) {
        const alarm = await prisma.alarmEvent.create({
          data: {
            deviceId: mtr.id,
            deviceCode: "ZONE_A_ESTOP",
            zone: "ZONE_A",
            severity: "CRITICAL",
            priorityLevel: "HIGH_HIGH",
            title: "KÍCH HOẠT DỪNG KHẨN CẤP (E-STOP)",
            message: `Người vận hành ${actor.fullName} đã kích hoạt E-STOP toàn Phân khu A.`,
            autoActionTaken: "Ngắt toàn bộ rơ-le Động cơ/Bơm & mở Van xả áp 100%",
            status: "UNACK",
          },
        });
        this.activeAlarms.unshift({
          id: alarm.id,
          deviceCode: alarm.deviceCode,
          zone: alarm.zone,
          severity: alarm.severity,
          priorityLevel: alarm.priorityLevel,
          title: alarm.title,
          message: alarm.message,
          autoActionTaken: alarm.autoActionTaken,
          status: alarm.status,
          ackNote: alarm.ackNote,
          acknowledgedBy: alarm.acknowledgedBy,
          acknowledgedAt: alarm.acknowledgedAt ? alarm.acknowledgedAt.toISOString() : null,
          createdAt: alarm.createdAt.toISOString(),
        });
      }

      await prisma.controlAuditLog.create({
        data: {
          actorId: actor.userId,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "E_STOP_TRIGGERED",
          targetDeviceCode: "ZONE_A_ALL",
          source: "OPERATOR_HMI",
          ipAddress,
          severity: "CRITICAL",
        },
      });
    } else {
      this.eStopActive = false;
      this.activeFaults.clear();
      this.lastInterlockMessage = null;
      this.lastInterlockLatencyMs = null;
      for (const dev of this.devices.values()) {
        if (dev.zone === "ZONE_A" && dev.status === "INTERLOCK_TRIPPED") {
          dev.status = "STOPPED";
          await prisma.device.update({
            where: { deviceCode: dev.deviceCode },
            data: { status: "STOPPED" },
          });
        }
      }
      await prisma.controlAuditLog.create({
        data: {
          actorId: actor.userId,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "E_STOP_RESET",
          targetDeviceCode: "ZONE_A_ALL",
          source: "OPERATOR_HMI",
          ipAddress,
          severity: "WARN",
        },
      });
    }

    this.broadcast();
    return this.getSnapshot();
  }

  async ingestEdgeHardware(
    deviceToken: string,
    payload: DeviceMetrics,
    ipAddress: string
  ) {
    await this.ensureInitialized();
    const dbDev = await prisma.device.findUnique({ where: { deviceToken } });
    if (!dbDev) {
      throw new Error("NOT_FOUND: Device Token không hợp lệ.");
    }

    const memDev = this.devices.get(dbDev.deviceCode);
    const mergedMetrics: DeviceMetrics = {
      ...(memDev?.metrics || {}),
      ...Object.fromEntries(
        Object.entries(payload).filter(([, v]) => typeof v === "number")
      ),
    };

    const now = new Date();
    this.hardwareOverrideUntil.set(dbDev.deviceCode, now.getTime() + 60_000);

    if (memDev) {
      memDev.metrics = mergedMetrics;
      memDev.isHardwareLive = true;
      memDev.isOnline = true;
      memDev.lastHeartbeatAt = now.toISOString();
    }

    await prisma.device.update({
      where: { id: dbDev.id },
      data: {
        isHardwareLive: true,
        isOnline: true,
        lastHeartbeatAt: now,
        lastMetricsJson: JSON.stringify(mergedMetrics),
      },
    });

    await prisma.telemetryReading.create({
      data: {
        deviceId: dbDev.id,
        zone: dbDev.zone,
        source: "ESP32_HARDWARE",
        temperatureC: mergedMetrics.temperatureC ?? null,
        vibrationMmS: mergedMetrics.vibrationMmS ?? null,
        rpm: mergedMetrics.rpm ?? null,
        currentAmp: mergedMetrics.currentAmp ?? null,
        pressureBar: mergedMetrics.pressureBar ?? null,
        flowRateLpm: mergedMetrics.flowRateLpm ?? null,
        tankLevelPct: mergedMetrics.tankLevelPct ?? null,
        valveOpenPct: mergedMetrics.valveOpenPct ?? null,
        pm25UgM3: mergedMetrics.pm25UgM3 ?? null,
        coPpm: mergedMetrics.coPpm ?? null,
        nh3Ppm: mergedMetrics.nh3Ppm ?? null,
        humidityPct: mergedMetrics.humidityPct ?? null,
        phLevel: mergedMetrics.phLevel ?? null,
        wastewaterFlowLpm: mergedMetrics.wastewaterFlowLpm ?? null,
        recordedAt: now,
      },
    });

    await prisma.controlAuditLog.create({
      data: {
        actorEmail: `ESP32:${dbDev.deviceCode}`,
        actorRole: "EDGE_DEVICE",
        action: "HARDWARE_TELEMETRY_INGEST",
        targetDeviceCode: dbDev.deviceCode,
        newStateJson: JSON.stringify(mergedMetrics),
        source: "ESP32_EDGE",
        ipAddress,
        severity: "INFO",
      },
    });

    const interlock = await this.evaluateRulesAndInterlocks(`ESP32:${dbDev.deviceCode}`);
    this.broadcast();

    return {
      deviceCode: dbDev.deviceCode,
      metrics: mergedMetrics,
      controlState: memDev?.controlState || safeJsonParse(dbDev.controlStateJson, {}),
      interlock,
    };
  }
}

const globalForEngine = globalThis as unknown as {
  __nexusPlantEngine?: HybridPlantEngine;
};

export const plantEngine =
  globalForEngine.__nexusPlantEngine ?? new HybridPlantEngine();

if (process.env.NODE_ENV !== "production") {
  globalForEngine.__nexusPlantEngine = plantEngine;
}
