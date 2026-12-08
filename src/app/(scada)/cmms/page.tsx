import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CmmsWorkspaceClient } from "@/components/cmms/cmms-workspace";

export const dynamic = "force-dynamic";

export default async function CmmsPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const [orders, parts] = await Promise.all([
    prisma.workOrder.findMany({
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
    prisma.sparePart.findMany({
      orderBy: [{ stockQty: "asc" }, { sku: "asc" }],
    }),
  ]);

  const canControl =
    session.role === "PLANT_DIRECTOR" || session.role === "CONTROL_ENGINEER";

  return (
    <CmmsWorkspaceClient
      initialOrders={orders}
      initialParts={parts}
      canControl={canControl}
    />
  );
}
