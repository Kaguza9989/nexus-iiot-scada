import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { plantEngine } from "@/server/engine/plant-engine";
import { ScadaShell } from "@/components/scada-shell";
import { TelemetryStreamProvider } from "@/components/scada/telemetry-stream-context";

export default async function ScadaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  await plantEngine.ensureInitialized();
  const initialSnapshot = plantEngine.getSnapshot();

  return (
    <TelemetryStreamProvider initialSnapshot={initialSnapshot}>
      <ScadaShell session={session}>{children}</ScadaShell>
    </TelemetryStreamProvider>
  );
}
