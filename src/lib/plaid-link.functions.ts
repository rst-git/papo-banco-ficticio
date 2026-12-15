import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { readBankConfig } from "./bank/config.server";
import {
  clearPlaidConnection,
  readBankConnections,
  savePlaidConnection,
} from "./bank/connection-session.server";
import { formatMoney, type AnswerRow } from "./bank/finance-answer";
import {
  createPlaidLinkToken,
  exchangePlaidPublicToken,
  getPlaidInstitutionName,
  listPlaidAccounts,
  PlaidNotConfiguredError,
  removePlaidItem,
} from "./bank/plaid-api.server";
import { createPlaidAdapter } from "./bank/plaid.server";
import { loadSnapshot } from "./bank/provider.server";

// Server side of Plaid Link. The client id, the secret and the access token never
// leave these handlers; the browser only gets the Link-scoped link_token.

const NOT_CONFIGURED = "A integração com a Plaid Sandbox ainda não está configurada no servidor.";

function friendlyError(error: unknown, fallback: string): string {
  return error instanceof PlaidNotConfiguredError ? NOT_CONFIGURED : fallback;
}

export type LinkTokenResult = { ok: true; linkToken: string } | { ok: false; error: string };

/** POST /link/token/create (products=["transactions"], country_codes=["US"]). */
export const createPlaidLinkSession = createServerFn({ method: "POST" }).handler(
  async (): Promise<LinkTokenResult> => {
    try {
      const linkToken = await createPlaidLinkToken(readBankConfig(), crypto.randomUUID());
      return { ok: true, linkToken };
    } catch (error) {
      console.error("plaid link token failed", error);
      return {
        ok: false,
        error: friendlyError(
          error,
          "Não consegui iniciar a conexão com a Plaid agora. Tente novamente em instantes.",
        ),
      };
    }
  },
);

export type ExchangeResult =
  { ok: true; text: string; rows: AnswerRow[]; source: string } | { ok: false; error: string };

const exchangeInput = z.object({ publicToken: z.string().min(1).max(200) });

/**
 * Called when Plaid Link reports success: exchanges the public_token for the access
 * token, keeps it in the encrypted session cookie and reads the accounts and
 * transactions. The access token and the item id are never part of the result.
 */
export const exchangePlaidToken = createServerFn({ method: "POST" })
  .inputValidator((data) => exchangeInput.parse(data))
  .handler(async ({ data }): Promise<ExchangeResult> => {
    try {
      const config = readBankConfig();
      const previous = (await readBankConnections(config)).plaid;
      const { accessToken, itemId } = await exchangePlaidPublicToken(config, data.publicToken);
      let snapshot;
      let institution;
      let leftOut;
      try {
        institution = await getPlaidInstitutionName(config, accessToken);
        const connection = { accessToken, itemId, institution };
        snapshot = await loadSnapshot(
          createPlaidAdapter(config, connection, { waitForTransactions: true }),
        );
        leftOut = (await listPlaidAccounts(config, accessToken)).length - snapshot.accounts.length;
        await savePlaidConnection(config, connection);
      } catch (error) {
        // Nothing keeps this token, so the item must not stay alive at Plaid.
        await removePlaidItem(config, accessToken).catch(() => undefined);
        throw error;
      }
      if (previous && previous.itemId !== itemId) {
        await removePlaidItem(config, previous.accessToken).catch((error: unknown) => {
          console.error("plaid previous item remove failed", error);
        });
      }
      const accounts = snapshot.accounts.length;
      const transactions = snapshot.transactions.length;
      const skipped =
        leftOut > 0
          ? ` ${leftOut} ${leftOut === 1 ? "conta de empréstimo ou investimento ficou" : "contas de empréstimo ou investimento ficaram"} de fora.`
          : "";
      return {
        ok: true,
        text: `Conta de teste conectada pela Plaid: ${institution}. Encontrei ${accounts} ${accounts === 1 ? "conta" : "contas"} e ${transactions} ${transactions === 1 ? "transação" : "transações"}.${skipped} A Plaid agora é a fonte ativa: as respostas usam só esses dados.`,
        rows: snapshot.accounts.map((a) => ({
          label: a.name,
          detail: a.type === "credit_card" ? "Fatura atual" : "Saldo",
          value: formatMoney(a.balanceCents, a.currency),
        })),
        source: `Plaid Sandbox · ${institution}`,
      };
    } catch (error) {
      console.error("plaid token exchange failed", error);
      return {
        ok: false,
        error: friendlyError(
          error,
          "A conexão foi feita, mas não consegui ler as contas na Plaid. Tente conectar novamente.",
        ),
      };
    }
  });

/** Removes the item at Plaid (/item/remove) and forgets it in the session. */
export const disconnectPlaidItem = createServerFn({ method: "POST" }).handler(
  async (): Promise<{ ok: boolean }> => {
    try {
      const config = readBankConfig();
      const connection = (await readBankConnections(config)).plaid;
      await clearPlaidConnection(config);
      if (connection) {
        try {
          await removePlaidItem(config, connection.accessToken);
        } catch (error) {
          console.error("plaid item remove failed", error);
        }
      }
      return { ok: true };
    } catch (error) {
      console.error("plaid disconnect failed", error);
      return { ok: false };
    }
  },
);
