import { NextResponse } from "next/server";
import { handleApiError, requireAuth, requireRoles } from "@/lib/rbac";
import { plantEngine } from "@/server/engine/plant-engine";
import { mintBlockchainBlock, verifyBlockchain } from "@/server/services/blockchain.service";
import { QCVN_THRESHOLDS } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAuth();
    const chain = await verifyBlockchain();
    return NextResponse.json(chain);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST() {
  try {
    await requireRoles(["PLANT_DIRECTOR", "CONTROL_ENGINEER"]);
    await plantEngine.ensureInitialized();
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
      },
      carbonKgPerBatch: snap.energy.co2EmissionsKg,
    });

    const chain = await verifyBlockchain();
    return NextResponse.json({ block, chain }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
