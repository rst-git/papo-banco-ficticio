import type { BankConfig } from "./config.server";
import { createPlaidAdapter } from "./plaid.server";
import { createPluggyAdapter, type PluggyConnection } from "./pluggy.server";
import type { BankDataProvider, BankSnapshot } from "./types";

/**
 * Picks the adapter named by the server configuration. With Pluggy, a visitor who
 * connected a Sandbox item reads that item; everyone else gets the local demo data.
 */
export function getBankDataProvider(
  config: BankConfig,
  connection: PluggyConnection | null = null,
): BankDataProvider {
  return config.provider === "plaid"
    ? createPlaidAdapter(config)
    : createPluggyAdapter(config, connection);
}

export async function loadSnapshot(provider: BankDataProvider): Promise<BankSnapshot> {
  const [asOf, accounts, transactions] = await Promise.all([
    provider.getReferenceDate(),
    provider.getAccounts(),
    provider.getTransactions(),
  ]);
  return { provider: provider.name, asOf, accounts, transactions };
}
