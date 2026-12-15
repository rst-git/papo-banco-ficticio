import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";

import type { PluggyConnectPhase } from "@/hooks/use-pluggy-connect";
import {
  createPlaidLinkSession,
  disconnectPlaidItem,
  exchangePlaidToken,
  type ExchangeResult,
} from "@/lib/plaid-link.functions";

const LINK_SCRIPT = "https://cdn.plaid.com/link/v2/stable/link-initialize.js";
const LINK_FAILED = "A conexão não foi concluída no Plaid Link. Tente novamente.";
const NETWORK_FAILED =
  "Não foi possível falar com o servidor. Verifique sua conexão e tente novamente.";

interface PlaidHandler {
  open: () => void;
  destroy: () => void;
}
interface PlaidGlobal {
  create: (options: {
    token: string;
    onSuccess: (publicToken: string) => void;
    onExit: (error: unknown) => void;
  }) => PlaidHandler;
}

function plaidGlobal(): PlaidGlobal | undefined {
  return (window as unknown as { Plaid?: PlaidGlobal }).Plaid;
}

/** Plaid Link must be loaded from Plaid's own CDN; it is fetched on first use only. */
function loadPlaidLink(): Promise<PlaidGlobal> {
  const ready = plaidGlobal();
  if (ready) return Promise.resolve(ready);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = LINK_SCRIPT;
    script.async = true;
    script.onload = () => {
      const loaded = plaidGlobal();
      if (loaded) resolve(loaded);
      else reject(new Error("Plaid Link did not load"));
    };
    script.onerror = () => {
      script.remove();
      reject(new Error("Plaid Link did not load"));
    };
    document.head.appendChild(script);
  });
}

interface Handlers {
  onOpen: () => void;
  onConnected: (result: Extract<ExchangeResult, { ok: true }>) => void;
  onFailed: (error: string) => void;
  onDisconnected: () => void;
}

/**
 * Drives Plaid Link: asks the server for a link_token, opens Link and hands the
 * resulting public_token back to the server. Bank credentials are typed inside Plaid's
 * own window, and the access token stays on the server.
 */
export function usePlaidLink({ onOpen, onConnected, onFailed, onDisconnected }: Handlers) {
  const [phase, setPhase] = useState<PluggyConnectPhase>("idle");
  const createSession = useMutation({ mutationFn: useServerFn(createPlaidLinkSession) });
  const exchange = useMutation({ mutationFn: useServerFn(exchangePlaidToken) });
  const removeItem = useMutation({ mutationFn: useServerFn(disconnectPlaidItem) });

  const fail = (error: string) => {
    setPhase("idle");
    onFailed(error);
  };

  const connect = async () => {
    if (phase !== "idle") return;
    setPhase("starting");
    try {
      const session = await createSession.mutateAsync(undefined);
      if (!session.ok) return fail(session.error);
      const plaid = await loadPlaidLink();
      const handler = plaid.create({
        token: session.linkToken,
        onSuccess: (publicToken) => {
          setPhase("syncing");
          handler.destroy();
          exchange
            .mutateAsync({ data: { publicToken } })
            .then((result) => {
              if (!result.ok) return fail(result.error);
              setPhase("idle");
              onConnected(result);
            })
            .catch(() => fail(NETWORK_FAILED));
        },
        onExit: (error) => {
          handler.destroy();
          if (error) fail(LINK_FAILED);
          else setPhase((current) => (current === "widget" ? "idle" : current));
        },
      });
      setPhase("widget");
      onOpen();
      handler.open();
    } catch {
      fail(NETWORK_FAILED);
    }
  };

  const disconnect = async () => {
    if (phase !== "idle") return;
    setPhase("disconnecting");
    try {
      const result = await removeItem.mutateAsync(undefined);
      setPhase("idle");
      if (result.ok) onDisconnected();
      else onFailed("Não consegui desconectar a conta agora. Tente novamente em instantes.");
    } catch {
      fail(NETWORK_FAILED);
    }
  };

  return { phase, connect, disconnect };
}
