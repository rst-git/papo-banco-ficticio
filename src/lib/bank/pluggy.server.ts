import type { BankConfig } from "./config.server";
import { MOCK_ACCOUNTS, MOCK_REFERENCE_DATE, MOCK_TRANSACTIONS } from "./mock-data.server";
import type { BankDataProvider } from "./types";

export class ProviderNotImplementedError extends Error {}

// Pluggy adapter. In mock mode it serves the local demo data.
// Live mode (future): authenticate with config.pluggy.clientId/clientSecret, read
// /accounts and /transactions for the connected item, and map them to the normalized
// BankAccount / BankTransaction shapes. No external call is made at this stage.
export function createPluggyAdapter(config: BankConfig): BankDataProvider {
  const live = () => {
    throw new ProviderNotImplementedError("Pluggy live mode is not implemented yet");
  };
  const mock = config.mode === "mock";
  return {
    name: "pluggy",
    mode: config.mode,
    getReferenceDate: async () => (mock ? MOCK_REFERENCE_DATE : live()),
    getAccounts: async () => (mock ? MOCK_ACCOUNTS.map((a) => ({ ...a })) : live()),
    getTransactions: async () => (mock ? MOCK_TRANSACTIONS.map((t) => ({ ...t })) : live()),
  };
}
