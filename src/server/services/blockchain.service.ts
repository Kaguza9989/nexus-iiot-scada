import QRCode from "qrcode";
import { resolveRequestOrigin } from "@/lib/app-url";
import { prisma } from "@/lib/prisma";
import {
  computeBlockHash,
  computeEnvLedgerHash,
  computeMerkleRoot,
  computeValidatorSignature,
  sha256Hex,
} from "@/lib/crypto-hash";
import { findRecipe } from "@/lib/recipes";
import { appendSignedAuditLog } from "@/server/services/ledger.service";

const globalForBlockchain = globalThis as unknown as {
  __nexusBlockchainQueue?: Promise<unknown>;
  __nexusTamperBackup?: Map<string, string>;
};

const tamperBackup =
  globalForBlockchain.__nexusTamperBackup ??
  (globalForBlockchain.__nexusTamperBackup = new Map<string, string>());

function runSerialized<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForBlockchain.__nexusBlockchainQueue ?? Promise.resolve();
  const next = prev.then(fn, fn);
  globalForBlockchain.__nexusBlockchainQueue = next.catch(() => undefined);
  return next;
}

export async function mintBlockchainBlock(input: {
  blockType: "GENESIS" | "HACCP_BATCH" | "QCVN_ENV";
  refId: string;
  refCode: string;
  payload: Record<string, unknown>;
  carbonKgPerBatch?: number;
}) {
  return runSerialized(async () => {
    const latest = await prisma.blockchainBlock.findFirst({
      orderBy: { blockNumber: "desc" },
    });

    const blockNumber = latest ? latest.blockNumber + 1 : 0;
    const prevHash = latest ? latest.blockHash : "0".repeat(64);
    const minedAtIso = new Date().toISOString();
    const payloadJson = JSON.stringify(input.payload);
    const txHash = sha256Hex(`${blockNumber}|${input.blockType}|${input.refCode}|${payloadJson}|${minedAtIso}`);
    const merkleRoot = computeMerkleRoot([txHash, payloadJson, input.refCode]);
    const blockHash = computeBlockHash({
      blockNumber,
      blockType: input.blockType,
      refCode: input.refCode,
      prevHash,
      merkleRoot,
      txHash,
      payloadJson,
      minedAtIso,
    });
    const validatorSignature = computeValidatorSignature(blockHash);

    const block = await prisma.blockchainBlock.create({
      data: {
        blockNumber,
        blockType: input.blockType,
        refId: input.refId,
        refCode: input.refCode,
        prevHash,
        merkleRoot,
        txHash,
        blockHash,
        validatorSignature,
        smartContractStatus: "VERIFIED",
        payloadJson,
        carbonKgPerBatch: input.carbonKgPerBatch ?? 0,
        minedAtIso,
      },
    });

    await appendSignedAuditLog({
      actorEmail: "NEXUS_BLOCKCHAIN_CONTRACT",
      actorRole: "SYSTEM",
      action: "BLOCKCHAIN_BLOCK_MINTED",
      targetDeviceCode: input.refCode,
      newStateJson: JSON.stringify({
        blockNumber,
        blockType: input.blockType,
        blockHash: blockHash.slice(0, 16),
      }),
      source: "BLOCKCHAIN_LEDGER",
      severity: "INFO",
    });

    return block;
  });
}

export async function verifyBlockchain() {
  const blocks = await prisma.blockchainBlock.findMany({
    orderBy: { blockNumber: "asc" },
  });

  let expectedPrev = "0".repeat(64);
  let validBlocks = 0;
  let tamperedBlockNumber: number | null = null;
  let tamperedBlockId: string | null = null;

  const inspected = blocks.map((b) => {
    const recomputedMerkle = computeMerkleRoot([b.txHash, b.payloadJson, b.refCode]);
    const recomputedBlockHash = computeBlockHash({
      blockNumber: b.blockNumber,
      blockType: b.blockType,
      refCode: b.refCode,
      prevHash: b.prevHash,
      merkleRoot: b.merkleRoot,
      txHash: b.txHash,
      payloadJson: b.payloadJson,
      minedAtIso: b.minedAtIso,
    });
    const blockValid =
      b.prevHash === expectedPrev &&
      b.merkleRoot === recomputedMerkle &&
      b.blockHash === recomputedBlockHash &&
      b.smartContractStatus !== "TAMPERED";

    if (blockValid && tamperedBlockId === null) {
      validBlocks += 1;
    } else if (tamperedBlockId === null) {
      tamperedBlockId = b.id;
      tamperedBlockNumber = b.blockNumber;
    }
    expectedPrev = b.blockHash;

    return {
      ...b,
      isIntact: blockValid,
      canRestore: tamperBackup.has(b.id) || b.smartContractStatus === "TAMPERED",
    };
  });

  return {
    valid: blocks.length > 0 && tamperedBlockId === null,
    totalBlocks: blocks.length,
    validBlocks,
    tamperedBlockNumber,
    tamperedBlockId,
    blocks: inspected.slice().reverse(),
  };
}

export async function simulateTamper(blockId: string) {
  const block = await prisma.blockchainBlock.findUnique({ where: { id: blockId } });
  if (!block) {
    throw new Error("NOT_FOUND: Không tìm thấy Block.");
  }
  if (block.smartContractStatus !== "TAMPERED") {
    if (!tamperBackup.has(block.id)) {
      tamperBackup.set(block.id, block.payloadJson);
    }
    await appendSignedAuditLog({
      actorEmail: "BLOCKCHAIN_TAMPER_GUARD",
      actorRole: "SYSTEM",
      action: "BLOCKCHAIN_TAMPER_BACKUP",
      targetDeviceCode: block.id,
      previousStateJson: block.payloadJson,
      source: "BLOCKCHAIN_LEDGER",
      severity: "INFO",
    });
  }
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(block.payloadJson) as Record<string, unknown>;
  } catch {
    parsed = {};
  }
  const mutatedPayload = JSON.stringify({
    ...parsed,
    tamperedNotice: "MODIFIED_UNAUTHORIZED_TEST",
    peakTempC: 52.0,
    phLevel: 11.8,
  });

  await prisma.blockchainBlock.update({
    where: { id: block.id },
    data: {
      payloadJson: mutatedPayload,
      smartContractStatus: "TAMPERED",
    },
  });

  return verifyBlockchain();
}

export async function restoreTamperedBlock(blockId: string) {
  const block = await prisma.blockchainBlock.findUnique({ where: { id: blockId } });
  if (!block) {
    throw new Error("NOT_FOUND: Không tìm thấy Block.");
  }
  let original = tamperBackup.get(block.id);
  if (!original) {
    const backupLog = await prisma.controlAuditLog.findFirst({
      where: {
        action: "BLOCKCHAIN_TAMPER_BACKUP",
        targetDeviceCode: block.id,
      },
      orderBy: { createdAt: "desc" },
    });
    if (backupLog?.previousStateJson) {
      original = backupLog.previousStateJson;
    }
  }

  // Cryptographically recover QCVN_ENV block payload from EnvironmentalLedger if tampered before backup log existed
  if (!original && block.blockType === "QCVN_ENV") {
    try {
      const parsed = JSON.parse(block.payloadJson) as Record<string, unknown>;
      delete parsed.tamperedNotice;
      delete parsed.peakTempC;
      const nearbyEnvs = await prisma.environmentalLedger.findMany({
        where: {
          createdAt: {
            gte: new Date(block.createdAt.getTime() - 15_000),
            lte: new Date(block.createdAt.getTime() + 15_000),
          },
        },
      });
      for (const env of nearbyEnvs) {
        const candidate = JSON.stringify({ ...parsed, phLevel: env.phLevel });
        const candTx = sha256Hex(
          `${block.blockNumber}|${block.blockType}|${block.refCode}|${candidate}|${block.minedAtIso}`
        );
        if (candTx === block.txHash) {
          original = candidate;
          break;
        }
      }
    } catch {
      // ignore parse fallback
    }
  }

  if (original) {
    await prisma.blockchainBlock.update({
      where: { id: block.id },
      data: {
        payloadJson: original,
        smartContractStatus: "VERIFIED",
      },
    });
    tamperBackup.delete(block.id);
  } else {
    // Fallback if tampered without backup log: clean test marker and persist payloadJson
    let cleanedPayload = block.payloadJson;
    try {
      const parsed = JSON.parse(block.payloadJson) as Record<string, unknown>;
      delete parsed.tamperedNotice;
      cleanedPayload = JSON.stringify(parsed);
    } catch {
      // keep raw payload
    }
    await prisma.blockchainBlock.update({
      where: { id: block.id },
      data: {
        payloadJson: cleanedPayload,
        smartContractStatus: "VERIFIED",
      },
    });
  }
  return verifyBlockchain();
}

export async function restoreAllTamperedBlocks() {
  const current = await verifyBlockchain();
  const brokenBlocks = current.blocks.filter(
    (b) => !b.isIntact || b.smartContractStatus === "TAMPERED"
  );
  for (const b of brokenBlocks) {
    await restoreTamperedBlock(b.id);
  }
  return verifyBlockchain();
}

export async function getTracePassport(
  batchIdOrCode: string,
  origin = resolveRequestOrigin()
) {
  const batch = await prisma.batchOrder.findFirst({
    where: {
      OR: [
        { id: batchIdOrCode },
        { batchCode: batchIdOrCode },
        { lotNumber: batchIdOrCode },
      ],
    },
  });

  if (!batch) {
    return null;
  }

  const block = await prisma.blockchainBlock.findFirst({
    where: {
      OR: [{ refId: batch.id }, { refCode: batch.lotNumber || batch.batchCode }],
    },
    orderBy: { blockNumber: "desc" },
  });

  const verification = await verifyBlockchain();
  const blockInspect = block
    ? verification.blocks.find((b) => b.id === block.id) ?? null
    : null;

  const traceUrl = `${origin}/trace/${batch.id}`;
  const qrSvg = await QRCode.toString(traceUrl, {
    type: "svg",
    margin: 1,
    width: 180,
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  });

  const envRows = await prisma.environmentalLedger.findMany({
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  const envReadings = envRows.map((row) => {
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
    return {
      id: row.id,
      stationCode: row.stationCode,
      phLevel: row.phLevel,
      wastewaterFlowLpm: row.wastewaterFlowLpm,
      pm25UgM3: row.pm25UgM3,
      coPpm: row.coPpm,
      nh3Ppm: row.nh3Ppm,
      qcvnCompliant: row.qcvnCompliant,
      prevHash: row.prevHash,
      currentHash: row.currentHash,
      sealedAtIso: row.sealedAtIso,
      hashIntact: row.currentHash === recomputed,
    };
  });

  const recipe = findRecipe(batch.recipeKey);
  const journeyStages =
    recipe?.stages.map((st, idx) => ({
      index: idx + 1,
      name: st.name,
      description: st.description,
      completed: batch.status === "COMPLETED" || idx <= batch.currentStageIndex,
    })) ?? [];

  return {
    batch,
    block: blockInspect,
    chainValid: verification.valid,
    verified: Boolean(blockInspect?.isIntact) && verification.valid,
    traceUrl,
    qrSvg,
    carbonKgPerBatch: blockInspect?.carbonKgPerBatch ?? Number((batch.volumeLiters * 0.018).toFixed(2)),
    journeyStages,
    envReadings,
  };
}
