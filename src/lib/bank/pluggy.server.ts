import type { BankConfig } from "./config.server";
import { MOCK_ACCOUNTS, MOCK_REFERENCE_DATE, MOCK_TRANSACTIONS } from "./mock-data.server";
import {
  createPluggyApiKey,
  listPluggyAccounts,
  listPluggyTransactions,
} from "./pluggy-api.server";
import {
  isPostedTransaction,
  normalizePluggyAccount,
  normalizePluggyTransaction,
  saoPauloDate,
} from "./pluggy-normalize";
import type { BankAccount, BankDataProvider, BankTransaction } from "./types";

export class ProviderNotImplementedError extends Error {}

/** A Sandbox item the visitor connected through Pluggy Connect. */
export interface PluggyConnection {
  itemId: string;
  institution: string;
}

// Pluggy adapter. Without a connection it serves the local demo data. With one it
// authenticates on the server, reads the item's accounts and transactions from the
// Pluggy API and returns them in the normalized BankAccount / BankTransaction shapes.
export function createPluggyAdapter(
  config: BankConfig,
  connection: PluggyConnection | null,
): BankDataProvider {
  if (!connection) {
    return {
      name: "pluggy",
      mode: "mock",
      getReferenceDate: async () => MOCK_REFERENCE_DATE,
      getAccounts: async () => MOCK_ACCOUNTS.map((a) => ({ ...a })),
      getTransactions: async () => MOCK_TRANSACTIONS.map((t) => ({ ...t })),
    };
  }

  // One round of Pluggy calls per request, shared by the three getters.
  let loading: Promise<{ accounts: BankAccount[]; transactions: BankTransaction[] }> | undefined;
  const load = () => {
    loading ??= (async () => {
      const apiKey = await createPluggyApiKey(config);
      const rawAccounts = await listPluggyAccounts(apiKey, connection.itemId);
      const rawTransactions = await Promise.all(
        rawAccounts.map((account) => listPluggyTransactions(apiKey, account.id)),
      );
      return {
        accounts: rawAccounts.map((a) => normalizePluggyAccount(a, connection.institution)),
        transactions: rawTransactions
          .flat()
          .filter(isPostedTransaction)
          .map(normalizePluggyTransaction),
      };
    })();
    return loading;
  };

  return {
    name: "pluggy",
    mode: "live",
    getReferenceDate: async () => saoPauloDate(new Date()),
    getAccounts: async () => (await load()).accounts,
    getTransactions: async () => (await load()).transactions,
  };
}
