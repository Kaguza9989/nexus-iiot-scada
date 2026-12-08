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
