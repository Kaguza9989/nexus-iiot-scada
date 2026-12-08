import { notFound } from "next/navigation";
import { getTracePassport } from "@/server/services/blockchain.service";
import { TracePassportClient } from "@/components/blockchain/trace-passport-client";

export const dynamic = "force-dynamic";

export default async function TraceBatchPage({
  params,
}: {
  params: Promise<{ batchId: string }>;
}) {
  const { batchId } = await params;
  const passport = await getTracePassport(batchId);

  if (!passport) {
    notFound();
  }

  return <TracePassportClient initial={passport} />;
}
