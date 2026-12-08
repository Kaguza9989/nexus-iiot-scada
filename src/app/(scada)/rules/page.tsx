import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { RulesAlarmsClient } from "@/components/rules/rules-alarms-client";

export const dynamic = "force-dynamic";

export default async function RulesPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const [rules, alarms] = await Promise.all([
    prisma.automationRule.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.alarmEvent.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
  ]);

  const canEdit = session.role === "PLANT_DIRECTOR" || session.role === "CONTROL_ENGINEER";
  return <RulesAlarmsClient initialRules={rules} initialAlarms={alarms} canEdit={canEdit} />;
}
