import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { readBankConfig } from "./bank/config.server";
import { readBankConnections, setActiveSource } from "./bank/connection-session.server";
import type { BankProviderName } from "./bank/types";

// Which source answers the chat, and what is connected. Only names and flags leave
// the server: never the Pluggy item id or the Plaid access token.

export interface SourceStatus {
  connected: boolean;
  institution: string | null;
}

export interface BankConnectionStatus {
  activeSource: BankProviderName;
  pluggy: SourceStatus;
  plaid: SourceStatus;
}

const DISCONNECTED: SourceStatus = { connected: false, institution: null };

export const getBankConnectionStatus = createServerFn({ method: "GET" }).handler(
  async (): Promise<BankConnectionStatus> => {
    const config = readBankConfig();
    try {
      const { activeSource, pluggy, plaid } = await readBankConnections(config);
      return {
        activeSource,
        pluggy: pluggy ? { connected: true, institution: pluggy.institution } : DISCONNECTED,
        plaid: plaid ? { connected: true, institution: plaid.institution } : DISCONNECTED,
      };
    } catch (error) {
      console.error("bank connection status failed", error);
      return { activeSource: config.provider, pluggy: DISCONNECTED, plaid: DISCONNECTED };
    }
  },
);

const sourceInput = z.object({ source: z.enum(["pluggy", "plaid"]) });

/** Chooses the single source the next answers read from. */
export const setActiveBankSource = createServerFn({ method: "POST" })
  .inputValidator((data) => sourceInput.parse(data))
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    try {
      await setActiveSource(readBankConfig(), data.source);
      return { ok: true };
    } catch (error) {
      console.error("set active bank source failed", error);
      return { ok: false };
    }
  });
