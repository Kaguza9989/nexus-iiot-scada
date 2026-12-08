import assert from "node:assert/strict";
import { prisma } from "../src/lib/prisma";
import { plantEngine } from "../src/server/engine/plant-engine";
import { verifyLedgerIntegrity } from "../src/server/services/ledger.service";
import {
  restoreTamperedBlock,
  simulateTamper,
  verifyBlockchain,
} from "../src/server/services/blockchain.service";
import type { SessionPayload } from "../src/lib/auth";

async function runVerification() {
  console.log("===============================================================");
  console.log("  NEXUS SCADA V7.0 GOLDEN MASTER - AUTOMATED SYSTEM VERIFY");
  console.log("===============================================================\n");

  const directorUser = await prisma.user.findFirst({
    where: { role: "PLANT_DIRECTOR" },
  });

  if (!directorUser) {
    throw new Error("Missing seeded PLANT_DIRECTOR user. Run `npm run setup` first.");
  }

  const actor: SessionPayload = {
    userId: directorUser.id,
    email: directorUser.email,
    fullName: directorUser.fullName,
    role: "PLANT_DIRECTOR",
    department: directorUser.department,
    badgeCode: directorUser.badgeCode,
  };

  await plantEngine.ensureInitialized();

  // 1. PID Closed-Loop Controller & What-If Sandbox
  console.log("[1/3] Kiểm thử Bộ điều khiển Vòng kín PID & What-If Sandbox...");
  const pid = await plantEngine.updatePidConfig(
    { enabled: true, setpointTempC: 60.0, kp: 3.0, ki: 0.45, kd: 1.1 },
    actor,
    "127.0.0.1"
  );
  assert.equal(pid.enabled, true, "PID Auto phải ở trạng thái kích hoạt");
  assert.equal(pid.setpointTempC, 60.0, "PID Setpoint phải nhận đúng 60.0°C");

  const simPidOn = await plantEngine.runWhatIfSimulation({
    productionLoadPct: 115,
    ambientTempC: 38,
    usePidAuto: true,
    tariffType: "PEAK",
  });
  const simPidOff = await plantEngine.runWhatIfSimulation({
    productionLoadPct: 115,
    ambientTempC: 38,
    valveOverridePct: 20,
    usePidAuto: false,
    tariffType: "PEAK",
  });

  assert.equal(simPidOn.trajectory.length, 60, "What-If phải mô phỏng đủ 60 chu kỳ");
  const lastValvePidOn = simPidOn.trajectory[simPidOn.trajectory.length - 1]!.valvePct;
  assert.ok(
    lastValvePidOn > 20,
    `PID Auto phải mở rộng van làm mát (>20%), thực tế: ${lastValvePidOn}%`
  );
  assert.ok(
    simPidOn.peakMotorTempC <= simPidOff.peakMotorTempC,
    `PID Auto (${simPidOn.peakMotorTempC}°C) phải giữ nhiệt đỉnh thấp hơn hoặc bằng khóa van tay 20% (${simPidOff.peakMotorTempC}°C)`
  );
  console.log(
    `  -> PASS: PID SP=${pid.setpointTempC}°C, What-If Peak Temp PID=${simPidOn.peakMotorTempC}°C vs Manual-20%=${simPidOff.peakMotorTempC}°C.\n`
  );

  // 2. Auto-Interlock (<500ms), 0-RPM Deadband & LOTO Hard-Blocking
  console.log("[2/3] Kiểm thử Khóa liên động (<500ms), Deadband 0-RPM & LOTO...");
  const faultRes = await plantEngine.injectFault("MOTOR_JAM_OVERHEAT", actor, "127.0.0.1");
  assert.equal(faultRes.interlockTriggered, true, "Quá nhiệt động cơ phải kích hoạt Auto-Interlock");
  assert.ok(
    faultRes.interlockLatencyMs < 500,
    `Độ trễ Interlock phải <500ms, thực tế: ${faultRes.interlockLatencyMs}ms`
  );

  const snapAfterFault = plantEngine.getSnapshot();
  const motorAfterFault = snapAfterFault.devices.find((d) => d.deviceCode === "MTR-01");
  assert.ok(motorAfterFault, "Phải tìm thấy động cơ MTR-01 trong snapshot");
  assert.equal(
    motorAfterFault.status,
    "INTERLOCK_TRIPPED",
    "Trạng thái MTR-01 phải chuyển sang INTERLOCK_TRIPPED"
  );
  assert.equal(motorAfterFault.metrics.rpm, 0, "Khi cắt liên động, RPM phải về 0");
  assert.ok(
    (motorAfterFault.metrics.vibrationMmS ?? 99) <= 0.05,
    `Độ rung ở 0 RPM phải nằm trong vùng deadband <= 0.05 mm/s, thực tế: ${motorAfterFault.metrics.vibrationMmS}`
  );

  await plantEngine.injectFault("CLEAR_FAULTS", actor, "127.0.0.1");

  await plantEngine.setDeviceLoto(
    "MTR-01",
    true,
    "Automated verify LOTO test",
    actor,
    "127.0.0.1"
  );
  let lotoBlocked = false;
  try {
    await plantEngine.sendCommand(
      { deviceCode: "MTR-01", powerOn: true, frequencyHz: 45 },
      actor,
      "127.0.0.1"
    );
  } catch (err) {
    if (err instanceof Error && err.message.includes("LOTO")) {
      lotoBlocked = true;
    }
  }
  assert.equal(lotoBlocked, true, "Thiết bị đang khóa LOTO bắt buộc phải chặn lệnh khởi động");
  await plantEngine.setDeviceLoto("MTR-01", false, undefined, actor, "127.0.0.1");
  console.log(
    `  -> PASS: Interlock latency=${faultRes.interlockLatencyMs}ms, 0-RPM Vib=${motorAfterFault.metrics.vibrationMmS}mm/s, LOTO Hard-Block verified.\n`
  );

  // 3. SHA-256 Ledger & Blockchain Merkle Root Tamper Detection
  console.log("[3/3] Kiểm thử Toàn vẹn Sổ cái SHA-256 & Phát hiện Sửa trộm Blockchain...");
  const ledger = await verifyLedgerIntegrity();
  assert.equal(ledger.valid, true, "Chuỗi SHA-256 Ledger ban đầu phải hợp lệ 100%");
  assert.ok(ledger.envChain.total > 0, "Phải có bản ghi Telemetry/Env Chain");
  assert.ok(ledger.auditChain.total > 0, "Phải có bản ghi Audit Chain");

  const chainInitial = await verifyBlockchain();
  assert.equal(chainInitial.valid, true, "Chuỗi Nexus Blockchain ban đầu phải hợp lệ");
  assert.ok(chainInitial.totalBlocks >= 1, "Phải có ít nhất 1 Block trên chuỗi");

  const targetBlock = chainInitial.blocks[0]!;
  const tamperedChain = await simulateTamper(targetBlock.id);
  assert.equal(
    tamperedChain.valid,
    false,
    "Sau khi sửa trộm payload DB, verifyBlockchain() bắt buộc phải trả về valid=false"
  );
  assert.equal(
    tamperedChain.tamperedBlockId,
    targetBlock.id,
    "Hệ thống phải chỉ điểm đúng Block bị sửa trộm"
  );

  const restoredChain = await restoreTamperedBlock(targetBlock.id);
  assert.equal(
    restoredChain.valid,
    true,
    "Sau khi khôi phục Block gốc, chuỗi Blockchain phải trở lại hợp lệ"
  );
  console.log(
    `  -> PASS: Ledger valid (${ledger.envChain.total} env + ${ledger.auditChain.total} audit), Blockchain tampered & restored on Block #${targetBlock.blockNumber}.\n`
  );

  console.log("ALL_V7_VERIFICATION_CHECKS_PASSED (100% OK)");
}

runVerification()
  .then(async () => {
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("VERIFICATION FAILED:", error);
    await prisma.$disconnect();
    process.exit(1);
  });
