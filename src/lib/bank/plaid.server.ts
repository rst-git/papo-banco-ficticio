import type { BankConfig } from "./config.server";
import { MOCK_ACCOUNTS, MOCK_REFERENCE_DATE, MOCK_TRANSACTIONS } from "./mock-data.server";
import { listPlaidAccounts, listPlaidTransactions } from "./plaid-api.server";
import {
  isPostedPlaidTransaction,
  normalizePlaidAccount,
  normalizePlaidTransaction,
} from "./plaid-normalize";
import { saoPauloDate } from "./pluggy-normalize";
import type { BankAccount, BankDataProvider, BankTransaction } from "./types";

/** A Sandbox item the visitor connected through Plaid Link. Never leaves the server. */
export interface PlaidConnection {
  accessToken: string;
  itemId: string;
  institution: string;
}

export interface PlaidAdapterOptions {
  /** Right after Link, wait for Plaid to finish fetching the first transactions. */
  waitForTransactions?: boolean;
}

// Plaid adapter. Without a connection it serves the local demo data. With one it reads
// the item's accounts and transactions from the Plaid Sandbox API on the server and
// returns them in the normalized BankAccount / BankTransaction shapes.
export function createPlaidAdapter(
  config: BankConfig,
  connection: PlaidConnection | null,
  options: PlaidAdapterOptions = {},
): BankDataProvider {
  if (!connection) {
    return {
      name: "plaid",
      mode: "mock",
      getReferenceDate: async () => MOCK_REFERENCE_DATE,
      getAccounts: async () => MOCK_ACCOUNTS.map((a) => ({ ...a })),
      getTransactions: async () => MOCK_TRANSACTIONS.map((t) => ({ ...t })),
    };
  }

  // One round of Plaid calls per request, shared by the getters.
  let loading: Promise<{ accounts: BankAccount[]; transactions: BankTransaction[] }> | undefined;
  const load = () => {
    loading ??= (async () => {
      const [rawAccounts, rawTransactions] = await Promise.all([
        listPlaidAccounts(config, connection.accessToken),
        listPlaidTransactions(config, connection.accessToken, options.waitForTransactions === true),
      ]);
      const accounts = rawAccounts
        .map((a) => normalizePlaidAccount(a, connection.institution))
        .filter((a): a is BankAccount => a !== null);
      const known = new Set(accounts.map((a) => a.id));
      return {
        accounts,
        transactions: rawTransactions
          .filter((t) => isPostedPlaidTransaction(t) && known.has(t.account_id))
          .map(normalizePlaidTransaction),
      };
    })();
    return loading;
  };

  return {
    name: "plaid",
    mode: "live",
    getReferenceDate: async () => saoPauloDate(new Date()),
    getAccounts: async () => (await load()).accounts,
    getTransactions: async () => (await load()).transactions,
  };
}
