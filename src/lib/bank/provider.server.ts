import type { BankConfig } from "./config.server";
import { createPlaidAdapter } from "./plaid.server";
import { createPluggyAdapter } from "./pluggy.server";
import type { BankDataProvider, BankSnapshot } from "./types";

/** Picks the adapter named by the server configuration. */
export function getBankDataProvider(config: BankConfig): BankDataProvider {
  return config.provider === "plaid" ? createPlaidAdapter(config) : createPluggyAdapter(config);
}

export async function loadSnapshot(provider: BankDataProvider): Promise<BankSnapshot> {
  const [asOf, accounts, transactions] = await Promise.all([
    provider.getReferenceDate(),
    provider.getAccounts(),
    provider.getTransactions(),
  ]);
  return { asOf, accounts, transactions };
}
