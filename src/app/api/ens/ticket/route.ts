import { NextResponse } from "next/server";
import { isAddress, type Address } from "viem";
import { getEventBySlug } from "@/lib/mock/events";
import { verifyPrivyWalletOwnership } from "@/lib/server/blink-signer";
import {
  ENS_SUBNAME_ENABLED,
  ensExplorerTxUrl,
  mintSubnameTicket,
} from "@/lib/server/ens-subname";
import {
  parseDesiredLabel,
  labelBaseFromIdentity,
  type EnsTicket,
  type TicketTier,
} from "@/lib/ens";

interface TicketBody {
  slug: string;
  address: string;
  email?: string;
  desiredLabel?: string;
  tier?: TicketTier;
  accessToken?: string;
}

function bearerToken(req: Request, body: TicketBody): string | null {
  const header = req.headers.get("authorization");
  if (header?.startsWith("Bearer ")) return header.slice(7);
  return body.accessToken ?? null;
}

export async function POST(req: Request) {
  let body: TicketBody;
  try {
    body = (await req.json()) as TicketBody;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { slug, address, email, desiredLabel } = body;
  const tier: TicketTier = body.tier === "vip" ? "vip" : "ga";

  if (!address || !isAddress(address)) {
    return NextResponse.json({ error: "Invalid wallet address" }, { status: 400 });
  }

  const event = getEventBySlug(slug);
  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  // Verify the wallet belongs to the authenticated Privy user (503 = Privy not
  // configured locally -> treated as a pass, like the other routes).
  const ownership = await verifyPrivyWalletOwnership(
    bearerToken(req, body),
    address,
  );
  if (!ownership.ok && ownership.status !== 503) {
    return NextResponse.json({ error: ownership.error }, { status: ownership.status });
  }

  const parsed = parseDesiredLabel(
    desiredLabel || labelBaseFromIdentity({ email, wallet: address }),
  );
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  if (!ENS_SUBNAME_ENABLED) {
    return NextResponse.json(
      {
        error:
          "ENS tickets are not configured. Set ENS_SUBNAME_ENABLED, ENS_REGISTRY_ADDRESS, ENS_RESOLVER_ADDRESS, and MINTER_PRIVATE_KEY to issue subnames on Sepolia.",
      },
      { status: 503 },
    );
  }

  try {
    const result = await mintSubnameTicket({
      base: parsed.base,
      eventSlug: event.slug,
      eventTitle: event.title,
      owner: address as Address,
      tier,
    });

    const ticket: EnsTicket = {
      name: result.name,
      label: result.label,
      node: result.node,
      eventId: event.id,
      eventSlug: event.slug,
      eventTitle: event.title,
      wallet: result.wallet,
      tier: result.tier,
      expiry: result.expiry,
      txHash: result.txHash,
      recordsTxHash: result.recordsTxHash,
      explorerUrl: ensExplorerTxUrl(result.txHash),
      claimedAtISO: new Date().toISOString(),
      onchain: true,
    };

    return NextResponse.json({ ticket });
  } catch (err) {
    console.error("[ens/ticket] mint failed", err);
    const message =
      err instanceof Error && err.message
        ? err.message
        : "Could not issue your ENS ticket. Please try again.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
