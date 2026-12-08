import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { ScadaShell } from "@/components/scada-shell";

export default async function ScadaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  return <ScadaShell session={session}>{children}</ScadaShell>;
}
