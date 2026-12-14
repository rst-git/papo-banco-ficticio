import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";

import {
  createPluggyConnectSession,
  disconnectPluggyItem,
  savePluggyItem,
  type SaveItemResult,
} from "@/lib/pluggy-connect.functions";

export type PluggyConnectPhase = "idle" | "starting" | "widget" | "syncing" | "disconnecting";

const WIDGET_FAILED = "A conexão não foi concluída no Pluggy Connect. Tente novamente.";
const NETWORK_FAILED =
  "Não foi possível falar com o servidor. Verifique sua conexão e tente novamente.";

interface Handlers {
  onOpen: () => void;
  onConnected: (result: Extract<SaveItemResult, { ok: true }>) => void;
  onFailed: (error: string) => void;
  onDisconnected: () => void;
}

/**
 * Drives Pluggy Connect: asks the server for a Connect Token, opens the widget in
 * Sandbox mode and hands the resulting item id back to the server. Bank credentials
 * are typed inside Pluggy's own widget and never pass through this app.
 */
export function usePluggyConnect({ onOpen, onConnected, onFailed, onDisconnected }: Handlers) {
  const [phase, setPhase] = useState<PluggyConnectPhase>("idle");
  const createSession = useMutation({ mutationFn: useServerFn(createPluggyConnectSession) });
  const saveItem = useMutation({ mutationFn: useServerFn(savePluggyItem) });
  const removeItem = useMutation({ mutationFn: useServerFn(disconnectPluggyItem) });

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
      // Browser-only library: loaded on demand so it never runs during server rendering.
      const { PluggyConnect } = await import("pluggy-connect-sdk");
      const widget = new PluggyConnect({
        connectToken: session.connectToken,
        includeSandbox: true,
        // Only Pluggy's test institutions are offered in this demo.
        connectorIds: session.sandboxConnectorIds,
        language: "pt",
        onSuccess: async ({ item }) => {
          setPhase("syncing");
          try {
            const result = await saveItem.mutateAsync({ data: { itemId: item.id } });
            if (!result.ok) return fail(result.error);
            setPhase("idle");
            onConnected(result);
          } catch {
            fail(NETWORK_FAILED);
          }
        },
        onError: () => fail(WIDGET_FAILED),
        onClose: () => setPhase((current) => (current === "widget" ? "idle" : current)),
      });
      setPhase("widget");
      onOpen();
      await widget.init();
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
