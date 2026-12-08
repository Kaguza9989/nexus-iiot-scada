import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { VisionWorkspaceClient } from "@/components/vision/vision-workspace";

export const dynamic = "force-dynamic";

export default async function VisionPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const events = await prisma.visionEvent.findMany({
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  return <VisionWorkspaceClient initialEvents={events} />;
}
