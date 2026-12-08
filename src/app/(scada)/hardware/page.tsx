import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { HardwareIntegrationClient } from "@/components/hardware/hardware-client";

export const dynamic = "force-dynamic";

export default async function HardwarePage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const devices = await prisma.device.findMany({
    orderBy: [{ zone: "asc" }, { deviceCode: "asc" }],
    select: {
      id: true,
      deviceCode: true,
      name: true,
      zone: true,
      protocol: true,
      status: true,
      isHardwareLive: true,
      deviceToken: true,
    },
  });

  return <HardwareIntegrationClient devices={devices} />;
}
