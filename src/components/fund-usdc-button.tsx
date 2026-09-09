"use client";

import { useState } from "react";
import { Banknote, Loader2 } from "lucide-react";
import { useFundWallet } from "@privy-io/react-auth";
import { PRIVY_ENABLED, usePlaycesAuth } from "@/lib/auth/context";
import { ACTIVE_CHAIN, ACTIVE_USDC } from "@/lib/chain";
import { Button } from "@/components/ui/button";

/**
 * Opens Privy's funding modal so the attendee can onramp or deposit USDC
 * into their Playces (Privy) wallet on the settlement chain. Only mounted
 * inside PrivyProvider — demo mode renders nothing.
 */
export function FundUsdcButton({
  className,
  size = "sm",
  label,
}: {
  className?: string;
  size?: "sm" | "lg";
  label?: string;
}) {
  const { wallet, mode, authenticated } = usePlaycesAuth();
  if (!PRIVY_ENABLED || mode !== "privy" || !authenticated || !wallet) {
    return null;
  }
  return (
    <FundUsdcButtonInner
      address={wallet}
      className={className}
      size={size}
      label={label}
    />
  );
}

function FundUsdcButtonInner({
  address,
  className,
  size = "sm",
  label,
}: {
  address: string;
  className?: string;
  size?: "sm" | "lg";
  label?: string;
}) {
  const { fundWallet } = useFundWallet();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onFund = async () => {
    setPending(true);
    setError(null);
    try {
      await fundWallet({
        address,
        options: {
          chain: ACTIVE_CHAIN,
          amount: "25",
          asset: { erc20: ACTIVE_USDC },
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Funding cancelled.";
      if (!/exit|closed|cancel/i.test(msg)) {
        setError(msg);
      }
    } finally {
      setPending(false);
    }
  };

  return (
    <div className={className}>
      <Button
        type="button"
        variant="outline"
        size={size}
        onClick={() => void onFund()}
        disabled={pending}
        className="w-full"
      >
        {pending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Banknote className="size-4" />
        )}
        {pending
          ? "Opening Privy…"
          : (label ?? `Fund USDC on ${ACTIVE_CHAIN.name}`)}
      </Button>
      {error && (
        <p className="mt-1.5 text-xs text-[var(--destructive)]">{error}</p>
      )}
    </div>
  );
}
