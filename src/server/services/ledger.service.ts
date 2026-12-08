import { prisma } from "@/lib/prisma";
import { computeAuditHash, computeEnvLedgerHash } from "@/lib/crypto-hash";

export interface SignedAuditInput {
  actorId?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  targetDeviceCode?: string | null;
  previousStateJson?: string | null;
  newStateJson?: string | null;
  source?: string;
  ipAddress?: string;
  severity?: string;
}

export interface SignedEnvInput {
  stationCode?: string;
  phLevel: number;
  wastewaterFlowLpm: number;
  pm25UgM3: number;
  coPpm: number;
  nh3Ppm: number;
  qcvnCompliant: boolean;
}

const globalForLedger = globalThis as unknown as {
  __nexusLedgerQueue?: Promise<unknown>;
};

function runSerialized<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForLedger.__nexusLedgerQueue ?? Promise.resolve();
  const next = prev.then(fn, fn);
  globalForLedger.__nexusLedgerQueue = next.catch(() => undefined);
  return next;
}

export async function appendSignedAuditLog(input: SignedAuditInput) {
  return runSerialized(async () => {
    const latest = await prisma.controlAuditLog.findFirst({
      where: { currentHash: { not: "" } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { currentHash: true },
    });

    const prevHash = latest?.currentHash || "GENESIS";
    const hashTimestamp = new Date().toISOString();
    const actorEmail = input.actorEmail ?? "SYSTEM";
    const targetDeviceCode = input.targetDeviceCode ?? "";
    const newStateJson = input.newStateJson ?? "";
    const source = input.source ?? "OPERATOR_HMI";
    const severity = input.severity ?? "INFO";

    const currentHash = computeAuditHash(
      prevHash,
      {
        action: input.action,
        actorEmail,
        targetDeviceCode,
        newStateJson,
        source,
        severity,
      },
      hashTimestamp
    );

    return prisma.controlAuditLog.create({
      data: {
        actorId: input.actorId ?? null,
        actorEmail,
        actorRole: input.actorRole ?? "SYSTEM",
        action: input.action,
        targetDeviceCode: input.targetDeviceCode ?? null,
        previousStateJson: input.previousStateJson ?? null,
        newStateJson: input.newStateJson ?? null,
        source,
        ipAddress: input.ipAddress ?? "127.0.0.1",
        severity,
        prevHash,
        currentHash,
        hashTimestamp,
      },
    });
  });
}

export async function appendEnvironmentalLedger(input: SignedEnvInput) {
  return runSerialized(async () => {
    const latest = await prisma.environmentalLedger.findFirst({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { currentHash: true },
    });

    const prevHash = latest?.currentHash || "GENESIS";
    const sealedAtIso = new Date().toISOString();
    const stationCode = input.stationCode ?? "ENV-VSIP02";

    const currentHash = computeEnvLedgerHash(
      prevHash,
      {
        stationCode,
        phLevel: input.phLevel,
        wastewaterFlowLpm: input.wastewaterFlowLpm,
        pm25UgM3: input.pm25UgM3,
        coPpm: input.coPpm,
        nh3Ppm: input.nh3Ppm,
        qcvnCompliant: input.qcvnCompliant,
      },
      sealedAtIso
    );

    return prisma.environmentalLedger.create({
      data: {
        stationCode,
        phLevel: input.phLevel,
        wastewaterFlowLpm: input.wastewaterFlowLpm,
        pm25UgM3: input.pm25UgM3,
        coPpm: input.coPpm,
        nh3Ppm: input.nh3Ppm,
        qcvnCompliant: input.qcvnCompliant,
        prevHash,
        currentHash,
        sealedAtIso,
      },
    });
  });
}

export async function verifyLedgerIntegrity() {
  const [auditRows, envRows] = await Promise.all([
    prisma.controlAuditLog.findMany({
      where: { currentHash: { not: "" } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
    prisma.environmentalLedger.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
  ]);

  let expectedAuditPrev = "GENESIS";
  let auditValidCount = 0;
  let brokenAuditId: string | null = null;

  for (const row of auditRows) {
    const recomputed = computeAuditHash(
      row.prevHash,
      {
        action: row.action,
        actorEmail: row.actorEmail ?? "SYSTEM",
        targetDeviceCode: row.targetDeviceCode ?? "",
        newStateJson: row.newStateJson ?? "",
        source: row.source,
        severity: row.severity,
      },
      row.hashTimestamp
    );
    if (row.prevHash !== expectedAuditPrev || row.currentHash !== recomputed) {
      brokenAuditId = row.id;
      break;
    }
    auditValidCount += 1;
    expectedAuditPrev = row.currentHash;
  }

  let expectedEnvPrev = "GENESIS";
  let envValidCount = 0;
  let brokenEnvId: string | null = null;

  for (const row of envRows) {
    const recomputed = computeEnvLedgerHash(
      row.prevHash,
      {
        stationCode: row.stationCode,
        phLevel: row.phLevel,
        wastewaterFlowLpm: row.wastewaterFlowLpm,
        pm25UgM3: row.pm25UgM3,
        coPpm: row.coPpm,
        nh3Ppm: row.nh3Ppm,
        qcvnCompliant: row.qcvnCompliant,
      },
      row.sealedAtIso
    );
    if (row.prevHash !== expectedEnvPrev || row.currentHash !== recomputed) {
      brokenEnvId = row.id;
      break;
    }
    envValidCount += 1;
    expectedEnvPrev = row.currentHash;
  }

  const valid = brokenAuditId === null && brokenEnvId === null && envRows.length > 0;

  return {
    valid,
    verifiedAt: new Date().toISOString(),
    certificateTitle: valid
      ? "DỮ LIỆU NGUYÊN VẸN 100% — ĐẠT CHUẨN ĐỐI SOÁT TRUYỀN DỮ LIỆU SỞ TN&MT"
      : "CẢNH BÁO: PHÁT HIỆN SAI LỆCH CHUỖI BĂM SHA-256 TRONG SỔ CÁI!",
    auditChain: {
      total: auditRows.length,
      validCount: auditValidCount,
      brokenId: brokenAuditId,
      latestHash: auditRows[auditRows.length - 1]?.currentHash ?? "GENESIS",
    },
    envChain: {
      total: envRows.length,
      validCount: envValidCount,
      brokenId: brokenEnvId,
      latestHash: envRows[envRows.length - 1]?.currentHash ?? "GENESIS",
    },
  };
}
