import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { readBankConfig } from "./bank/config.server";
import {
  clearPluggyConnection,
  readPluggyConnection,
  savePluggyConnection,
} from "./bank/connection-session.server";
import { formatBRL, type AnswerRow } from "./bank/finance-answer";
import {
  createPluggyApiKey,
  createPluggyConnectToken,
  deletePluggyItem,
  getPluggyItem,
  listPluggySandboxConnectorIds,
  PluggyNotConfiguredError,
} from "./bank/pluggy-api.server";
import { createPluggyAdapter } from "./bank/pluggy.server";
import { loadSnapshot } from "./bank/provider.server";

// Server side of Pluggy Connect. The client id/secret and the API key never leave
// these handlers; the browser only gets the widget-scoped Connect Token.

const NOT_CONFIGURED = "A integração com o Pluggy ainda não está configurada no servidor.";

function friendlyError(error: unknown, fallback: string): string {
  return error instanceof PluggyNotConfiguredError ? NOT_CONFIGURED : fallback;
}

export interface BankConnectionStatus {
  connected: boolean;
  institution: string | null;
}

export const getBankConnectionStatus = createServerFn({ method: "GET" }).handler(
  async (): Promise<BankConnectionStatus> => {
    try {
      const connection = await readPluggyConnection(readBankConfig());
      return { connected: connection !== null, institution: connection?.institution ?? null };
    } catch (error) {
      console.error("bank connection status failed", error);
      return { connected: false, institution: null };
    }
  },
);

export type ConnectTokenResult =
  { ok: true; connectToken: string; sandboxConnectorIds: number[] } | { ok: false; error: string };

/** Authenticates with Pluggy (POST /auth) and issues a Connect Token for the widget. */
export const createPluggyConnectSession = createServerFn({ method: "POST" }).handler(
  async (): Promise<ConnectTokenResult> => {
    try {
      const apiKey = await createPluggyApiKey(readBankConfig());
      const [connectToken, sandboxConnectorIds] = await Promise.all([
        createPluggyConnectToken(apiKey),
        listPluggySandboxConnectorIds(apiKey),
      ]);
      return { ok: true, connectToken, sandboxConnectorIds };
    } catch (error) {
      console.error("pluggy connect token failed", error);
      return {
        ok: false,
        error: friendlyError(
          error,
          "Não consegui iniciar a conexão com o Pluggy agora. Tente novamente em instantes.",
        ),
      };
    }
  },
);

export type SaveItemResult =
  { ok: true; text: string; rows: AnswerRow[]; source: string } | { ok: false; error: string };

const itemInput = z.object({ itemId: z.uuid() });

/**
 * Called when Pluggy Connect reports success: checks the item on the server, keeps
 * its id in the encrypted session cookie and reads the accounts and transactions.
 */
export const savePluggyItem = createServerFn({ method: "POST" })
  .inputValidator((data) => itemInput.parse(data))
  .handler(async ({ data }): Promise<SaveItemResult> => {
    try {
      const config = readBankConfig();
      const apiKey = await createPluggyApiKey(config);
      const item = await getPluggyItem(apiKey, data.itemId);
      if (item.connector.isSandbox !== true) {
        return {
          ok: false,
          error: "Esta demonstração aceita apenas instituições de teste do Pluggy Sandbox.",
        };
      }
      const connection = { itemId: item.id, institution: item.connector.name };
      const snapshot = await loadSnapshot(createPluggyAdapter(config, connection));
      await savePluggyConnection(config, connection);
      const accounts = snapshot.accounts.length;
      const transactions = snapshot.transactions.length;
      return {
        ok: true,
        text: `Conta de teste conectada: ${connection.institution}. Encontrei ${accounts} ${accounts === 1 ? "conta" : "contas"} e ${transactions} ${transactions === 1 ? "transação" : "transações"}. A partir de agora, as respostas usam esses dados.`,
        rows: snapshot.accounts.map((a) => ({
          label: a.name,
          detail: a.type === "credit_card" ? "Fatura atual" : "Saldo",
          value: formatBRL(a.balanceCents),
        })),
        source: `Pluggy Sandbox · ${connection.institution}`,
      };
    } catch (error) {
      console.error("pluggy save item failed", error);
      return {
        ok: false,
        error: friendlyError(
          error,
          "A conexão foi feita, mas não consegui ler as contas no Pluggy. Tente conectar novamente.",
        ),
      };
    }
  });

/** Forgets the connected item (and removes it at Pluggy); answers go back to demo data. */
export const disconnectPluggyItem = createServerFn({ method: "POST" }).handler(
  async (): Promise<{ ok: boolean }> => {
    try {
      const config = readBankConfig();
      const connection = await readPluggyConnection(config);
      await clearPluggyConnection(config);
      if (connection) {
        try {
          await deletePluggyItem(await createPluggyApiKey(config), connection.itemId);
        } catch (error) {
          console.error("pluggy item delete failed", error);
        }
      }
      return { ok: true };
    } catch (error) {
      console.error("pluggy disconnect failed", error);
      return { ok: false };
    }
  },
);
