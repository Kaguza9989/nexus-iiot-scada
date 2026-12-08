import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { resolveRequestOrigin } from "@/lib/app-url";
import { getTracePassport } from "@/server/services/blockchain.service";
import { TracePassportClient } from "@/components/blockchain/trace-passport-client";

export const dynamic = "force-dynamic";

export default async function TraceBatchPage({
  params,
}: {
  params: Promise<{ batchId: string }>;
}) {
  const { batchId } = await params;
  const headerStore = await headers();
  const origin = resolveRequestOrigin(headerStore);
  const passport = await getTracePassport(batchId, origin);

  if (!passport) {
    notFound();
  }

  return <TracePassportClient initial={passport} />;
}
