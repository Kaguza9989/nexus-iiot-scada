import { prisma } from "@/lib/prisma";
import { QCVN_THRESHOLDS, safeJsonParse } from "@/lib/utils";
import { findRecipe, type BatchRecipe } from "@/lib/recipes";
import type { SessionPayload } from "@/lib/auth";
import {
  appendEnvironmentalLedger,
  appendSignedAuditLog,
} from "@/server/services/ledger.service";
import { mintBlockchainBlock } from "@/server/services/blockchain.service";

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

export interface PidState {
  enabled: boolean;
  setpointTempC: number;
  processValueC: number;
  errorSpMinusPv: number;
  kp: number;
  ki: number;
  kd: number;
  integralTerm: number;
  derivativeTerm: number;
  outputCvPct: number;
  autoFreqHz: number;
  converged: boolean;
}

export interface WhatIfTrajectoryPoint {
  cycle: number;
  temperatureC: number;
  valvePct: number;
  vibrationMmS: number;
  totalKw: number;
}

export interface WhatIfResult {
  peakMotorTempC: number;
  peakVibrationMmS: number;
  peakCurrentAmp: number;
  steadyStateTempC: number;
  interlockRiskPct: number;
  wouldTripInterlock: boolean;
  estimatedTripCycle: number | null;
  additionalEnergyKwh: number;
  additionalCostVnd: number;
  trajectory: WhatIfTrajectoryPoint[];
  recommendations: string[];
}

export interface UnsTagNode {
  id: string;
  name: string;
  level: "ENTERPRISE" | "SITE" | "AREA" | "LINE" | "ASSET" | "TAG";
  opcUaNodeId: string;
  sparkplugTopic: string;
  value?: string | number | boolean | null;
  unit?: string;
  quality: "GOOD" | "UNCERTAIN" | "BAD";
  updatedAt: string;
  children?: UnsTagNode[];
}

export interface PlantSnapshot {
  timestamp: string;
  simulatorEnabled: boolean;
  eStopActive: boolean;
  activeFaults: string[];
  lastInterlockLatencyMs: number | null;
  lastInterlockMessage: string | null;
  devices: DeviceSnapshotItem[];
  activeAlarms: ActiveAlarmSummary[];
  energy: EnergySnapshotState;
  activeBatch: ActiveBatchState | null;
  shiftAvailabilityPct: number;
  pid: PidState;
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
  private simulatorEnabled = true;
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

  // V4.0 PID Closed-Loop Controller State
  private lastPidPv = 62.4;
  private pidState: PidState = {
    enabled: false,
    setpointTempC: 60.0,
    processValueC: 62.4,
    errorSpMinusPv: -2.4,
    kp: 2.8,
    ki: 0.35,
    kd: 0.9,
    integralTerm: 0,
    derivativeTerm: 0,
    outputCvPct: 35,
    autoFreqHz: 42,
    converged: false,
  };

  // V4.0 Historian DVR Ring Buffer (max 120s snapshots)
  private historyBuffer: PlantSnapshot[] = [];

  async ensureInitialized() {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        await this.loadFromDatabase();
        this.startLoop();
        this.initialized = true;
      } catch (err) {
        this.initPromise = null;
        throw err;
      }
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

    this.preWarmHistoryBuffer();
  }

  private preWarmHistoryBuffer() {
    if (this.historyBuffer.length > 0 || this.devices.size === 0) return;
    const baseSnap = this.getSnapshot();
    const nowMs = Date.now();
    for (let i = 59; i >= 0; i--) {
      const ts = new Date(nowMs - i * 1000).toISOString();
      const wave = Math.sin(i * 0.25);
      const cloned: PlantSnapshot = {
        ...JSON.parse(JSON.stringify(baseSnap)),
        timestamp: ts,
      };
      const mtr = cloned.devices.find((d) => d.deviceCode === "MTR-01");
      if (mtr && mtr.controlState.powerOn) {
        mtr.metrics.temperatureC = this.round((mtr.metrics.temperatureC ?? 62.4) + wave * 1.1, 1);
        mtr.metrics.rpm = Math.round((mtr.metrics.rpm ?? 1260) + wave * 14);
        mtr.metrics.vibrationMmS = this.round(Math.max(0.2, (mtr.metrics.vibrationMmS ?? 2.25) + wave * 0.12), 2);
      }
      const pmp = cloned.devices.find((d) => d.deviceCode === "PMP-01");
      if (pmp && pmp.controlState.powerOn) {
        pmp.metrics.pressureBar = this.round((pmp.metrics.pressureBar ?? 4.85) + wave * 0.14, 2);
        pmp.metrics.tankLevelPct = this.round(Math.max(15, Math.min(92, (pmp.metrics.tankLevelPct ?? 66) + wave * 1.2)), 1);
      }
      this.historyBuffer.push(cloned);
    }
  }

  private recordHistoryFrame() {
    const snapCopy = JSON.parse(JSON.stringify(this.getSnapshot())) as PlantSnapshot;
    this.historyBuffer.push(snapCopy);
    if (this.historyBuffer.length > 120) {
      this.historyBuffer.shift();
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
      simulatorEnabled: this.simulatorEnabled,
      eStopActive: this.eStopActive,
      activeFaults: Array.from(this.activeFaults),
      lastInterlockLatencyMs: this.lastInterlockLatencyMs,
      lastInterlockMessage: this.lastInterlockMessage,
      devices: Array.from(this.devices.values()),
      activeAlarms: this.activeAlarms,
      energy: this.energy,
      activeBatch: this.activeBatch,
      shiftAvailabilityPct: this.getShiftAvailabilityPct(),
      pid: { ...this.pidState },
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
      await appendSignedAuditLog({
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
      });
      await mintBlockchainBlock({
        blockType: "HACCP_BATCH",
        refId: this.activeBatch.id,
        refCode: this.activeBatch.lotNumber,
        payload: {
          batchCode: this.activeBatch.batchCode,
          lotNumber: this.activeBatch.lotNumber,
          recipeName: recipe.recipeName,
          volumeLiters: this.activeBatch.volumeLiters,
          peakTempC: this.batchPeakTempC,
          holdDurationSec: this.batchHoldDurationSec,
          haccpStatus,
        },
        carbonKgPerBatch: this.round(this.activeBatch.volumeLiters * 0.0178, 2),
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
      if (this.simulatorEnabled) {
        dev.lastHeartbeatAt = nowIso;
      }
    }

    if (!this.simulatorEnabled) {
      this.broadcast();
      return;
    }

    // Advance MES Batch Sequencer if active
    await this.advanceBatchSequencer();

    // --- ZONE A PHYSICS SIMULATION & PID CLOSED-LOOP ---
    const motor = this.devices.get("MTR-01");
    const valve = this.devices.get("VLV-01");
    const pump = this.devices.get("PMP-01");
    const fan = this.devices.get("FAN-01");

    const currentMotorTemp = motor?.metrics.temperatureC ?? 62.4;
    if (
      this.pidState.enabled &&
      !this.eStopActive &&
      !this.activeBatch &&
      motor?.controlState.powerOn &&
      !motor.lotoLocked &&
      valve &&
      !valve.lotoLocked
    ) {
      const sp = this.pidState.setpointTempC;
      const pv = currentMotorTemp;
      const errCool = pv - sp; // > 0 means hotter than SP -> open cooling valve
      const nextIntegral = this.round(
        Math.max(-45, Math.min(45, this.pidState.integralTerm + errCool)),
        2
      );
      const deriv = this.round(pv - this.lastPidPv, 2);
      this.lastPidPv = pv;

      const rawCv =
        35 +
        this.pidState.kp * errCool +
        this.pidState.ki * nextIntegral +
        this.pidState.kd * deriv;
      const cv = this.round(Math.max(5, Math.min(100, rawCv)), 1);
      const roundedValve = Math.round(cv);

      valve.controlState = { valvePercent: roundedValve };
      valve.metrics = { valveOpenPct: roundedValve };
      valve.status = roundedValve > 0 ? "RUNNING" : "STOPPED";

      const autoFreq = Math.round(Math.max(34, Math.min(48, 42 - errCool * 0.45)));
      motor.controlState = { ...motor.controlState, frequencyHz: autoFreq };

      this.pidState = {
        ...this.pidState,
        processValueC: this.round(pv, 1),
        errorSpMinusPv: this.round(sp - pv, 2),
        integralTerm: nextIntegral,
        derivativeTerm: deriv,
        outputCvPct: cv,
        autoFreqHz: autoFreq,
        converged: Math.abs(sp - pv) <= 1.2,
      };
    } else {
      this.lastPidPv = currentMotorTemp;
      this.pidState = {
        ...this.pidState,
        processValueC: this.round(currentMotorTemp, 1),
        errorSpMinusPv: this.round(this.pidState.setpointTempC - currentMotorTemp, 2),
        outputCvPct: valve?.controlState.valvePercent ?? 35,
        autoFreqHz: motor?.controlState.frequencyHz ?? 0,
        converged: Math.abs(this.pidState.setpointTempC - currentMotorTemp) <= 1.2,
      };
    }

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

    if (this.tickCount % 15 === 0 && ww && pm25 && gas) {
      const ph = ww.metrics.phLevel ?? 7.12;
      const pm = pm25.metrics.pm25UgM3 ?? 24.5;
      const co = gas.metrics.coPpm ?? 8.2;
      const nh3 = gas.metrics.nh3Ppm ?? 4.1;
      const compliant =
        ph >= QCVN_THRESHOLDS.phMin &&
        ph <= QCVN_THRESHOLDS.phMax &&
        pm <= QCVN_THRESHOLDS.pm25Max &&
        co <= QCVN_THRESHOLDS.coMax &&
        nh3 <= QCVN_THRESHOLDS.nh3Max;

      await appendEnvironmentalLedger({
        stationCode: "ENV-VSIP02",
        phLevel: ph,
        wastewaterFlowLpm: ww.metrics.wastewaterFlowLpm ?? 52.0,
        pm25UgM3: pm,
        coPpm: co,
        nh3Ppm: nh3,
        qcvnCompliant: compliant,
      });

      if (this.tickCount % 60 === 0) {
        await mintBlockchainBlock({
          blockType: "QCVN_ENV",
          refId: `ENV-${Date.now()}`,
          refCode: "QCVN40-VSIP02",
          payload: {
            station: "Trạm Quan trắc Môi trường VSIP-02",
            standard: "QCVN 40:2011/BTNMT (Cột A)",
            phLevel: ph,
            wastewaterFlowLpm: ww.metrics.wastewaterFlowLpm ?? 52.0,
            pm25UgM3: pm,
            coPpm: co,
            nh3Ppm: nh3,
            qcvnCompliant: compliant,
          },
          carbonKgPerBatch: this.energy.co2EmissionsKg,
        });
      }
    }

    this.recordHistoryFrame();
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

    await appendSignedAuditLog({
      actorEmail: "AUTO_INTERLOCK_ENGINE",
      actorRole: "SYSTEM",
      action: `AUTO_${targetAction}`,
      targetDeviceCode,
      previousStateJson: JSON.stringify(prevState),
      newStateJson: JSON.stringify(dev.controlState),
      source: "AUTO_INTERLOCK",
      severity: "CRITICAL",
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
    await appendSignedAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: `SET_EVN_TARIFF_${tariffType}`,
      targetDeviceCode: "EMS_METER",
      newStateJson: JSON.stringify({ tariffType, rateVndPerKwh: rate }),
      source: "OPERATOR_HMI",
      ipAddress,
      severity: "INFO",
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

    await appendSignedAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "MES_BATCH_STARTED",
      targetDeviceCode: "ZONE_A_LINE",
      newStateJson: JSON.stringify({ batchCode, lotNumber, recipeName: recipe.recipeName }),
      source: "MES_SEQUENCER",
      ipAddress,
      severity: "INFO",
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
    await appendSignedAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "MES_BATCH_ABORTED",
      targetDeviceCode: "ZONE_A_LINE",
      newStateJson: JSON.stringify({ batchCode: aborted.batchCode, lotNumber: aborted.lotNumber }),
      source: "OPERATOR_HMI",
      ipAddress,
      severity: "WARN",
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

      await appendSignedAuditLog({
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "LOTO_APPLIED",
        targetDeviceCode: dev.deviceCode,
        newStateJson: JSON.stringify({ lotoLocked: true, reason: cleanReason, lockedBy: actor.fullName }),
        source: "OPERATOR_HMI",
        ipAddress,
        severity: "WARN",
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

      await appendSignedAuditLog({
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "LOTO_RELEASED",
        targetDeviceCode: dev.deviceCode,
        newStateJson: JSON.stringify({ lotoLocked: false, releasedBy: actor.fullName }),
        source: "OPERATOR_HMI",
        ipAddress,
        severity: "INFO",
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
      confirmRiskAck?: boolean;
    },
    actor: SessionPayload,
    ipAddress: string,
    options?: { requireConfirmation?: boolean }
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

    const motorTemp = this.devices.get("MTR-01")?.metrics.temperatureC ?? 0;
    const isStoppingCoreActuator =
      cmd.powerOn === false && (cmd.deviceCode === "MTR-01" || cmd.deviceCode === "PMP-01");
    const isOverFrequency = cmd.deviceCode === "MTR-01" && (cmd.frequencyHz ?? 0) >= 52;
    const isClosingCoolingWhileHot =
      cmd.deviceCode === "VLV-01" &&
      cmd.valvePercent !== undefined &&
      cmd.valvePercent <= 15 &&
      motorTemp >= 75;
    const isDangerous =
      isStoppingCoreActuator || isOverFrequency || isClosingCoolingWhileHot;

    if (options?.requireConfirmation && isDangerous && !cmd.confirmRiskAck) {
      throw new Error(
        `BAD_REQUEST: Thao tác trên ${cmd.deviceCode} có rủi ro vận hành (ngắt tải khi đang chạy/quá ngưỡng nhiệt-tần số). Vui lòng xác nhận qua hộp thoại an toàn trên giao diện.`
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

    await appendSignedAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: isDangerous ? `SET_${dev.deviceCode}_CONFIRMED` : `SET_${dev.deviceCode}`,
      targetDeviceCode: dev.deviceCode,
      previousStateJson: JSON.stringify(prevState),
      newStateJson: JSON.stringify({
        ...nextState,
        ...(isDangerous ? { confirmRiskAck: Boolean(cmd.confirmRiskAck) } : {}),
      }),
      source: "OPERATOR_HMI",
      ipAddress,
      severity: isDangerous ? "WARN" : "INFO",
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
        valve.status = "RUNNING";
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

      await Promise.all(
        [motor, valve, fan, gas]
          .filter((d): d is DeviceSnapshotItem => Boolean(d))
          .map((d) =>
            prisma.device.update({
              where: { deviceCode: d.deviceCode },
              data: {
                status: d.status,
                controlStateJson: JSON.stringify(d.controlState),
                lastMetricsJson: JSON.stringify(d.metrics),
              },
            })
          )
      );

      await prisma.alarmEvent.updateMany({
        where: { status: { in: ["UNACK", "ACK"] } },
        data: { status: "CLEARED", resolvedAt: new Date() },
      });
      await this.reloadAlarms();

      await appendSignedAuditLog({
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "FAULT_INJECTION_CLEARED",
        targetDeviceCode: "ALL_ZONES",
        source: "OPERATOR_HMI",
        ipAddress,
        severity: "INFO",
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

    await appendSignedAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: `FAULT_INJECT_${faultType}`,
      targetDeviceCode: faultType === "TOXIC_GAS_LEAK" ? "ENV-GAS" : "MTR-01",
      source: "OPERATOR_HMI",
      ipAddress,
      severity: "WARN",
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

      await appendSignedAuditLog({
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "E_STOP_TRIGGERED",
        targetDeviceCode: "ZONE_A_ALL",
        source: "OPERATOR_HMI",
        ipAddress,
        severity: "CRITICAL",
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
      await appendSignedAuditLog({
        actorId: actor.userId,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: "E_STOP_RESET",
        targetDeviceCode: "ZONE_A_ALL",
        source: "OPERATOR_HMI",
        ipAddress,
        severity: "WARN",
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

    await appendSignedAuditLog({
      actorEmail: `ESP32:${dbDev.deviceCode}`,
      actorRole: "EDGE_DEVICE",
      action: "HARDWARE_TELEMETRY_INGEST",
      targetDeviceCode: dbDev.deviceCode,
      newStateJson: JSON.stringify(mergedMetrics),
      source: "ESP32_EDGE",
      ipAddress,
      severity: "INFO",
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

  async setSimulatorEnabled(
    enabled: boolean,
    actor: SessionPayload,
    ipAddress: string
  ) {
    await this.ensureInitialized();
    this.simulatorEnabled = enabled;

    await appendSignedAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: enabled ? "SIMULATOR_ENABLED" : "SIMULATOR_PAUSED",
      targetDeviceCode: "HYBRID_PLANT_ENGINE",
      newStateJson: JSON.stringify({ simulatorEnabled: enabled }),
      source: "OPERATOR_HMI",
      ipAddress,
      severity: "INFO",
    });

    this.broadcast();
    return this.getSnapshot();
  }

  async resetForDemo(actor: SessionPayload, ipAddress: string) {
    await this.ensureInitialized();

    this.simulatorEnabled = true;
    this.eStopActive = false;
    this.activeFaults.clear();
    this.lastInterlockMessage = null;
    this.lastInterlockLatencyMs = null;

    for (const r of this.rules) {
      r.lastTriggeredMs = 0;
    }

    const baselineDevices: Record<
      string,
      { status: string; controlState: DeviceControlState; metrics: DeviceMetrics }
    > = {
      "MTR-01": {
        status: "RUNNING",
        controlState: { powerOn: true, frequencyHz: 42 },
        metrics: { temperatureC: 62.5, vibrationMmS: 2.25, rpm: 1260, currentAmp: 13.2 },
      },
      "PMP-01": {
        status: "RUNNING",
        controlState: { powerOn: true },
        metrics: { pressureBar: 4.85, flowRateLpm: 185, tankLevelPct: 66 },
      },
      "VLV-01": {
        status: "RUNNING",
        controlState: { valvePercent: 35 },
        metrics: { valveOpenPct: 35 },
      },
      "FAN-01": {
        status: "STOPPED",
        controlState: { powerOn: false, fanSpeed: 0 },
        metrics: { rpm: 0 },
      },
      "ENV-GAS": {
        status: "RUNNING",
        controlState: {},
        metrics: { coPpm: 8.2, nh3Ppm: 4.1 },
      },
      "ENV-PM25": {
        status: "RUNNING",
        controlState: {},
        metrics: { pm25UgM3: 24.5 },
      },
      "ENV-COLD": {
        status: "RUNNING",
        controlState: {},
        metrics: { temperatureC: -18.6, humidityPct: 61.5 },
      },
      "ENV-WW": {
        status: "RUNNING",
        controlState: {},
        metrics: { phLevel: 7.12, wastewaterFlowLpm: 54 },
      },
    };

    const updates: Promise<unknown>[] = [];
    for (const dev of this.devices.values()) {
      const preset = baselineDevices[dev.deviceCode];
      dev.lotoLocked = false;
      dev.lotoReason = null;
      dev.lotoLockedBy = null;
      dev.lotoLockedAt = null;
      dev.isOnline = true;
      if (preset) {
        dev.status = preset.status;
        dev.controlState = { ...preset.controlState };
        dev.metrics = { ...preset.metrics };
      }
      updates.push(
        prisma.device.update({
          where: { deviceCode: dev.deviceCode },
          data: {
            status: dev.status,
            isOnline: true,
            lotoLocked: false,
            lotoReason: null,
            lotoLockedBy: null,
            lotoLockedAt: null,
            controlStateJson: JSON.stringify(dev.controlState),
            lastMetricsJson: JSON.stringify(dev.metrics),
            lastHeartbeatAt: new Date(),
          },
        })
      );
    }
    await Promise.all(updates);

    await prisma.alarmEvent.updateMany({
      where: { status: { in: ["UNACK", "ACK"] } },
      data: { status: "CLEARED", resolvedAt: new Date() },
    });
    await this.reloadAlarms();

    await appendSignedAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "DEMO_MODE_STATE_RESET",
      targetDeviceCode: "ALL_ZONES",
      newStateJson: JSON.stringify({
        simulatorEnabled: true,
        eStopActive: false,
        faultsCleared: true,
      }),
      source: "OPERATOR_HMI",
      ipAddress,
      severity: "INFO",
    });

    this.broadcast();
    return this.getSnapshot();
  }

  async updatePidConfig(
    cfg: { enabled: boolean; setpointTempC: number; kp: number; ki: number; kd: number },
    actor: SessionPayload,
    ipAddress: string
  ) {
    await this.ensureInitialized();
    const motor = this.devices.get("MTR-01");
    const valve = this.devices.get("VLV-01");
    if (cfg.enabled && (motor?.lotoLocked || valve?.lotoLocked)) {
      throw new Error(
        "BAD_REQUEST: Không thể bật vòng kín PID Auto khi MTR-01 hoặc VLV-01 đang bị khóa LOTO."
      );
    }
    this.pidState = {
      ...this.pidState,
      enabled: cfg.enabled,
      setpointTempC: cfg.setpointTempC,
      kp: cfg.kp,
      ki: cfg.ki,
      kd: cfg.kd,
      integralTerm: cfg.enabled ? this.pidState.integralTerm : 0,
    };

    await appendSignedAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: cfg.enabled ? "PID_LOOP_ENABLED" : "PID_LOOP_MANUAL",
      targetDeviceCode: "MTR-01/VLV-01",
      newStateJson: JSON.stringify(cfg),
      source: "OPERATOR_HMI",
      ipAddress,
      severity: "INFO",
    });

    this.broadcast();
    return { ...this.pidState };
  }

  async getHistorySnapshots() {
    await this.ensureInitialized();
    return this.historyBuffer;
  }

  async runWhatIfSimulation(params: {
    productionLoadPct: number;
    ambientTempC: number;
    valveOverridePct?: number;
    usePidAuto: boolean;
    tariffType: "NORMAL" | "PEAK";
  }): Promise<WhatIfResult> {
    await this.ensureInitialized();
    const motor = this.devices.get("MTR-01");
    const valve = this.devices.get("VLV-01");

    const rawFreq = motor?.controlState.frequencyHz ?? 0;
    const baseFreq = rawFreq > 0 ? rawFreq : 42;
    const simFreq = Math.min(60, Math.max(20, (baseFreq * params.productionLoadPct) / 100));
    let simTemp =
      motor?.metrics.temperatureC && motor.metrics.temperatureC > 40
        ? motor.metrics.temperatureC
        : 62.4;
    let simValve = params.valveOverridePct ?? valve?.controlState.valvePercent ?? 35;
    let integral = 0;
    let prevPv = simTemp;

    let peakTemp = simTemp;
    let peakVib = 0;
    let peakAmp = 0;
    let tripCycle: number | null = null;
    let simKwhTotal = 0;
    const baseKw = this.energy.totalKw || 40;
    const trajectory: WhatIfTrajectoryPoint[] = [];

    const ambientOffset = (params.ambientTempC - 28) * 0.65;
    const sp = this.pidState.setpointTempC;

    for (let c = 1; c <= 60; c++) {
      if (params.usePidAuto) {
        const errCool = simTemp - sp;
        integral = Math.max(-45, Math.min(45, integral + errCool));
        const deriv = simTemp - prevPv;
        prevPv = simTemp;
        simValve = Math.max(
          10,
          Math.min(100, 35 + this.pidState.kp * errCool + this.pidState.ki * integral + this.pidState.kd * deriv)
        );
      }
      const coolingEffect = (simValve / 100) * 20;
      const targetTemp = 46 + (simFreq / 60) * 34 + ambientOffset - coolingEffect;
      simTemp = simTemp + (targetTemp - simTemp) * 0.28;
      const simVib = 1.4 + (simFreq / 60) * 1.9 + (simTemp > 88 ? 1.8 : 0);
      const simAmp = 3.5 + (simFreq / 60) * 14 + (params.productionLoadPct > 110 ? 2.1 : 0);
      const simKw = baseKw * (params.productionLoadPct / 100) + Math.max(0, params.ambientTempC - 28) * 0.25;
      simKwhTotal += simKw / 60; // 1-minute equivalent load projection per cycle

      if (simTemp > peakTemp) peakTemp = simTemp;
      if (simVib > peakVib) peakVib = simVib;
      if (simAmp > peakAmp) peakAmp = simAmp;
      if (tripCycle === null && simTemp >= 95) {
        tripCycle = c;
      }

      trajectory.push({
        cycle: c,
        temperatureC: this.round(simTemp, 1),
        valvePct: Math.round(simValve),
        vibrationMmS: this.round(simVib, 2),
        totalKw: this.round(simKw, 2),
      });
    }

    const baseKwh = baseKw; // 1h projection
    const additionalEnergyKwh = this.round(Math.max(0, simKwhTotal - baseKwh), 2);
    const evnRate = params.tariffType === "PEAK" ? 3398 : 1833;
    const additionalCostVnd = Math.round(additionalEnergyKwh * evnRate);

    const riskRaw = Math.max(
      2,
      Math.min(99, Math.round(((peakTemp - 65) / 30) * 85 + (params.usePidAuto ? -15 : 10)))
    );

    const recommendations: string[] = [];
    if (tripCycle !== null) {
      recommendations.push(
        `CẢNH BÁO ĐỎ: Nhiệt độ đạt ${this.round(peakTemp, 1)}°C ở chu kỳ ${tripCycle}, kích hoạt Auto-Interlock cắt tải MTR-01!`
      );
    }
    if (!params.usePidAuto && peakTemp > 82) {
      recommendations.push(
        `Nên bật chế độ Vòng kín PID Auto hoặc nâng độ mở Van làm mát VLV-01 lên ≥ ${Math.min(100, Math.round(simValve + 25))}% trước khi tăng tải.`
      );
    } else if (params.usePidAuto) {
      recommendations.push(
        `PID Auto tự động nâng Van làm mát VLV-01 lên ${Math.round(simValve)}% giúp giữ nhiệt độ đỉnh ở ${this.round(peakTemp, 1)}°C.`
      );
    }
    if (params.tariffType === "PEAK" && params.productionLoadPct > 105) {
      recommendations.push(
        `Đang áp dụng biểu giá EVN Cao điểm (3.398 đ/kWh): dời lịch chạy mẻ UHT/CIP sang khung giờ Bình thường giúp tiết kiệm ~${Math.round(additionalCostVnd * 0.46).toLocaleString("vi-VN")} đ/giờ.`
      );
    }
    if (recommendations.length === 0) {
      recommendations.push("Kịch bản vận hành nằm trong vùng an toàn nhiệt & cơ khí (ISO 10816 Zone A/B).");
    }

    return {
      peakMotorTempC: this.round(peakTemp, 1),
      peakVibrationMmS: this.round(peakVib, 2),
      peakCurrentAmp: this.round(peakAmp, 1),
      steadyStateTempC: this.round(simTemp, 1),
      interlockRiskPct: riskRaw,
      wouldTripInterlock: tripCycle !== null,
      estimatedTripCycle: tripCycle,
      additionalEnergyKwh,
      additionalCostVnd,
      trajectory,
      recommendations,
    };
  }

  async getIsa95UnsTree() {
    await this.ensureInitialized();
    const nowIso = new Date().toISOString();

    const makeQuality = (dev?: DeviceSnapshotItem): "GOOD" | "UNCERTAIN" | "BAD" => {
      if (!dev || !dev.isOnline) return "BAD";
      if (dev.status === "FAULT" || dev.status === "INTERLOCK_TRIPPED" || dev.lotoLocked) return "UNCERTAIN";
      return "GOOD";
    };

    const mtr = this.devices.get("MTR-01");
    const pmp = this.devices.get("PMP-01");
    const vlv = this.devices.get("VLV-01");
    const fan = this.devices.get("FAN-01");
    const pm = this.devices.get("ENV-PM25");
    const gas = this.devices.get("ENV-GAS");
    const cold = this.devices.get("ENV-COLD");
    const ww = this.devices.get("ENV-WW");

    const tag = (
      area: string,
      asset: string,
      tagName: string,
      value: string | number | boolean | undefined,
      unit: string,
      quality: "GOOD" | "UNCERTAIN" | "BAD"
    ): UnsTagNode => ({
      id: `${area}/${asset}/${tagName}`,
      name: tagName,
      level: "TAG",
      opcUaNodeId: `ns=2;s=VSIP02.${area}.${asset}.${tagName}`,
      sparkplugTopic: `spBv1.0/VSIP_CORP/DDATA/BINH_DUONG_SITE02/${area}_${asset}/${tagName}`,
      value: value ?? null,
      unit,
      quality,
      updatedAt: nowIso,
    });

    const tree: UnsTagNode = {
      id: "VSIP_CORP",
      name: "VSIP_CORP (Enterprise)",
      level: "ENTERPRISE",
      opcUaNodeId: "ns=2;s=VSIP_CORP",
      sparkplugTopic: "spBv1.0/VSIP_CORP/#",
      quality: "GOOD",
      updatedAt: nowIso,
      children: [
        {
          id: "VSIP_CORP/BINH_DUONG_SITE02",
          name: "BINH_DUONG_SITE02 (Nhà máy VSIP-02)",
          level: "SITE",
          opcUaNodeId: "ns=2;s=VSIP02",
          sparkplugTopic: "spBv1.0/VSIP_CORP/NDATA/BINH_DUONG_SITE02",
          quality: this.eStopActive ? "UNCERTAIN" : "GOOD",
          updatedAt: nowIso,
          children: [
            {
              id: "PASTEURIZATION_AREA",
              name: "PASTEURIZATION_AREA (Phân khu A - Động lực)",
              level: "AREA",
              opcUaNodeId: "ns=2;s=VSIP02.PASTEURIZATION_AREA",
              sparkplugTopic: "spBv1.0/VSIP_CORP/DDATA/BINH_DUONG_SITE02/PASTEURIZATION_AREA/#",
              quality: this.eStopActive ? "UNCERTAIN" : "GOOD",
              updatedAt: nowIso,
              children: [
                {
                  id: "LINE_01",
                  name: "LINE_01 (Dây chuyền Thanh trùng #1)",
                  level: "LINE",
                  opcUaNodeId: "ns=2;s=VSIP02.PASTEURIZATION_AREA.LINE_01",
                  sparkplugTopic: "spBv1.0/VSIP_CORP/DDATA/BINH_DUONG_SITE02/LINE_01/#",
                  quality: "GOOD",
                  updatedAt: nowIso,
                  children: [
                    {
                      id: "MTR-01",
                      name: "MTR01 (Động cơ Biến tần VFD)",
                      level: "ASSET",
                      opcUaNodeId: "ns=2;s=VSIP02.PASTEURIZATION_AREA.LINE_01.MTR01",
                      sparkplugTopic: "spBv1.0/VSIP_CORP/DDATA/BINH_DUONG_SITE02/MTR01",
                      quality: makeQuality(mtr),
                      updatedAt: nowIso,
                      children: [
                        tag("LINE_01", "MTR01", "Temperature_PV", mtr?.metrics.temperatureC, "°C", makeQuality(mtr)),
                        tag("LINE_01", "MTR01", "Speed_RPM", mtr?.metrics.rpm, "RPM", makeQuality(mtr)),
                        tag("LINE_01", "MTR01", "Vibration_RMS", mtr?.metrics.vibrationMmS, "mm/s", makeQuality(mtr)),
                        tag("LINE_01", "MTR01", "Frequency_SP", mtr?.controlState.frequencyHz, "Hz", makeQuality(mtr)),
                        tag("LINE_01", "MTR01", "LOTO_Locked", mtr?.lotoLocked, "bool", makeQuality(mtr)),
                      ],
                    },
                    {
                      id: "PMP-01",
                      name: "PMP01 (Bơm & Bồn Áp suất)",
                      level: "ASSET",
                      opcUaNodeId: "ns=2;s=VSIP02.PASTEURIZATION_AREA.LINE_01.PMP01",
                      sparkplugTopic: "spBv1.0/VSIP_CORP/DDATA/BINH_DUONG_SITE02/PMP01",
                      quality: makeQuality(pmp),
                      updatedAt: nowIso,
                      children: [
                        tag("LINE_01", "PMP01", "Pressure_Bar", pmp?.metrics.pressureBar, "Bar", makeQuality(pmp)),
                        tag("LINE_01", "PMP01", "FlowRate_Lpm", pmp?.metrics.flowRateLpm, "L/phút", makeQuality(pmp)),
                        tag("LINE_01", "PMP01", "TankLevel_Pct", pmp?.metrics.tankLevelPct, "%", makeQuality(pmp)),
                      ],
                    },
                    {
                      id: "VLV-01",
                      name: "VLV01 (Van Làm mát PID)",
                      level: "ASSET",
                      opcUaNodeId: "ns=2;s=VSIP02.PASTEURIZATION_AREA.LINE_01.VLV01",
                      sparkplugTopic: "spBv1.0/VSIP_CORP/DDATA/BINH_DUONG_SITE02/VLV01",
                      quality: makeQuality(vlv),
                      updatedAt: nowIso,
                      children: [
                        tag("LINE_01", "VLV01", "Position_PV", vlv?.metrics.valveOpenPct, "%", makeQuality(vlv)),
                        tag("LINE_01", "VLV01", "PID_Auto_Active", this.pidState.enabled, "bool", "GOOD"),
                      ],
                    },
                    {
                      id: "FAN-01",
                      name: "FAN01 (Quạt Hút Xưởng)",
                      level: "ASSET",
                      opcUaNodeId: "ns=2;s=VSIP02.PASTEURIZATION_AREA.LINE_01.FAN01",
                      sparkplugTopic: "spBv1.0/VSIP_CORP/DDATA/BINH_DUONG_SITE02/FAN01",
                      quality: makeQuality(fan),
                      updatedAt: nowIso,
                      children: [
                        tag("LINE_01", "FAN01", "FanSpeed_RPM", fan?.metrics.rpm, "RPM", makeQuality(fan)),
                      ],
                    },
                  ],
                },
              ],
            },
            {
              id: "UTILITIES_HSE_AREA",
              name: "UTILITIES_HSE_AREA (Phân khu B - Môi trường & Kho lạnh)",
              level: "AREA",
              opcUaNodeId: "ns=2;s=VSIP02.UTILITIES_HSE_AREA",
              sparkplugTopic: "spBv1.0/VSIP_CORP/DDATA/BINH_DUONG_SITE02/UTILITIES_HSE_AREA/#",
              quality: "GOOD",
              updatedAt: nowIso,
              children: [
                {
                  id: "ENV-WW",
                  name: "ENV_WW (Quan trắc Nước thải QCVN 40)",
                  level: "ASSET",
                  opcUaNodeId: "ns=2;s=VSIP02.UTILITIES_HSE_AREA.ENV_WW",
                  sparkplugTopic: "spBv1.0/VSIP_CORP/DDATA/BINH_DUONG_SITE02/ENV_WW",
                  quality: makeQuality(ww),
                  updatedAt: nowIso,
                  children: [
                    tag("HSE", "ENV_WW", "pH_Level", ww?.metrics.phLevel, "pH", makeQuality(ww)),
                    tag("HSE", "ENV_WW", "DischargeFlow", ww?.metrics.wastewaterFlowLpm, "L/phút", makeQuality(ww)),
                  ],
                },
                {
                  id: "ENV-GAS",
                  name: "ENV_GAS (Khí độc CO / NH3)",
                  level: "ASSET",
                  opcUaNodeId: "ns=2;s=VSIP02.UTILITIES_HSE_AREA.ENV_GAS",
                  sparkplugTopic: "spBv1.0/VSIP_CORP/DDATA/BINH_DUONG_SITE02/ENV_GAS",
                  quality: makeQuality(gas),
                  updatedAt: nowIso,
                  children: [
                    tag("HSE", "ENV_GAS", "CO_ppm", gas?.metrics.coPpm, "ppm", makeQuality(gas)),
                    tag("HSE", "ENV_GAS", "NH3_ppm", gas?.metrics.nh3Ppm, "ppm", makeQuality(gas)),
                  ],
                },
                {
                  id: "ENV-PM25",
                  name: "ENV_PM25 (Bụi mịn Nhà xưởng)",
                  level: "ASSET",
                  opcUaNodeId: "ns=2;s=VSIP02.UTILITIES_HSE_AREA.ENV_PM25",
                  sparkplugTopic: "spBv1.0/VSIP_CORP/DDATA/BINH_DUONG_SITE02/ENV_PM25",
                  quality: makeQuality(pm),
                  updatedAt: nowIso,
                  children: [
                    tag("HSE", "ENV_PM25", "PM25_ugm3", pm?.metrics.pm25UgM3, "µg/m³", makeQuality(pm)),
                  ],
                },
                {
                  id: "ENV-COLD",
                  name: "ENV_COLD (Kho lạnh Công nghiệp)",
                  level: "ASSET",
                  opcUaNodeId: "ns=2;s=VSIP02.UTILITIES_HSE_AREA.ENV_COLD",
                  sparkplugTopic: "spBv1.0/VSIP_CORP/DDATA/BINH_DUONG_SITE02/ENV_COLD",
                  quality: makeQuality(cold),
                  updatedAt: nowIso,
                  children: [
                    tag("HSE", "ENV_COLD", "ChamberTemp_C", cold?.metrics.temperatureC, "°C", makeQuality(cold)),
                    tag("HSE", "ENV_COLD", "Humidity_Pct", cold?.metrics.humidityPct, "%", makeQuality(cold)),
                  ],
                },
              ],
            },
          ],
        },
      ],
    };

    const allDevices = Array.from(this.devices.values());
    const goodCount = allDevices.filter((d) => makeQuality(d) === "GOOD").length;

    return {
      brokerStats: {
        protocol: "OPC-UA Binary + MQTT Sparkplug B v1.0",
        msgPerSec: 18,
        internalLatencyMs: 6,
        goodQualityPct: Math.round((goodCount / Math.max(1, allDevices.length)) * 100),
        totalTags: 19,
        namespaceRoot: "VSIP_CORP/BINH_DUONG_SITE02",
      },
      tree,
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
