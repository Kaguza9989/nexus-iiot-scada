import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { verifyBlockchain } from "@/server/services/blockchain.service";
import { BlockchainWorkspaceClient } from "@/components/blockchain/blockchain-workspace";

export const dynamic = "force-dynamic";

export default async function BlockchainPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const chain = await verifyBlockchain();
  const canMint = session.role === "PLANT_DIRECTOR" || session.role === "CONTROL_ENGINEER";
  const canTamperTest =
    canMint || session.role === "SAFETY_AUDITOR";

  return (
    <BlockchainWorkspaceClient
      initialChain={chain}
      canMint={canMint}
      canTamperTest={canTamperTest}
    />
  );
}
