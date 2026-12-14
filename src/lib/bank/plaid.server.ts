import type { BankConfig } from "./config.server";
import { MOCK_ACCOUNTS, MOCK_REFERENCE_DATE, MOCK_TRANSACTIONS } from "./mock-data.server";
import { ProviderNotImplementedError } from "./pluggy.server";
import type { BankDataProvider } from "./types";

// Plaid adapter. In mock mode it serves the local demo data.
// Live mode (future): use config.plaid.clientId/secret/environment to call
// /accounts/balance/get and /transactions/sync, then map the results to the normalized
// BankAccount / BankTransaction shapes. No external call is made at this stage.
export function createPlaidAdapter(config: BankConfig): BankDataProvider {
  const live = () => {
    throw new ProviderNotImplementedError("Plaid live mode is not implemented yet");
  };
  const mock = config.mode === "mock";
  return {
    name: "plaid",
    mode: config.mode,
    getReferenceDate: async () => (mock ? MOCK_REFERENCE_DATE : live()),
    getAccounts: async () => (mock ? MOCK_ACCOUNTS.map((a) => ({ ...a })) : live()),
    getTransactions: async () => (mock ? MOCK_TRANSACTIONS.map((t) => ({ ...t })) : live()),
  };
}
