import { createHash } from "node:crypto";

export interface AuditHashPayload {
  action: string;
  actorEmail: string;
  targetDeviceCode: string;
  newStateJson: string;
  source: string;
  severity: string;
}

export interface EnvLedgerHashPayload {
  stationCode: string;
  phLevel: number;
  wastewaterFlowLpm: number;
  pm25UgM3: number;
  coPpm: number;
  nh3Ppm: number;
  qcvnCompliant: boolean;
}

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

export function computeAuditHash(
  prevHash: string,
  payload: AuditHashPayload,
  hashTimestamp: string
): string {
  const canonical = [
    prevHash || "GENESIS",
    payload.action,
    payload.actorEmail,
    payload.targetDeviceCode,
    payload.newStateJson,
    payload.source,
    payload.severity,
    hashTimestamp,
  ].join("|");
  return sha256Hex(canonical);
}

export function computeEnvLedgerHash(
  prevHash: string,
  payload: EnvLedgerHashPayload,
  sealedAtIso: string
): string {
  const canonical = [
    prevHash || "GENESIS",
    payload.stationCode,
    Number(payload.phLevel).toFixed(2),
    Number(payload.wastewaterFlowLpm).toFixed(1),
    Number(payload.pm25UgM3).toFixed(1),
    Number(payload.coPpm).toFixed(1),
    Number(payload.nh3Ppm).toFixed(1),
    payload.qcvnCompliant ? "1" : "0",
    sealedAtIso,
  ].join("|");
  return sha256Hex(canonical);
}

export function computeMerkleRoot(leaves: string[]): string {
  if (leaves.length === 0) return sha256Hex("EMPTY_MERKLE");
  let level = leaves.map((l) => sha256Hex(l));
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1] ?? left;
      next.push(sha256Hex(left + right));
    }
    level = next;
  }
  return level[0];
}

export function computeBlockHash(fields: {
  blockNumber: number;
  blockType: string;
  refCode: string;
  prevHash: string;
  merkleRoot: string;
  txHash: string;
  payloadJson: string;
  minedAtIso: string;
}): string {
  const canonical = [
    String(fields.blockNumber),
    fields.blockType,
    fields.refCode,
    fields.prevHash,
    fields.merkleRoot,
    fields.txHash,
    fields.payloadJson,
    fields.minedAtIso,
  ].join("|");
  return sha256Hex(canonical);
}

export function computeValidatorSignature(blockHash: string): string {
  return `NXS-VAL-VSIP02:${sha256Hex(`VSIP02_SMART_CONTRACT:${blockHash}`).slice(0, 32)}`;
}
