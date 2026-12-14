import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { LandingContent } from "@/components/landing/landing-content";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [session, deviceCount, ruleCount, readingCount] = await Promise.all([
    getSession(),
    prisma.device.count(),
    prisma.automationRule.count({ where: { enabled: true } }),
    prisma.telemetryReading.count(),
  ]);

  return (
    <LandingContent
      isLoggedIn={Boolean(session)}
      deviceCount={deviceCount}
      ruleCount={ruleCount}
      readingCount={readingCount}
    />
  );
}
