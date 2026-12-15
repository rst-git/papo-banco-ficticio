import type { BankConfig } from "./config.server";
import type { BankConnections } from "./connection-session.server";
import { createPlaidAdapter } from "./plaid.server";
import { createPluggyAdapter } from "./pluggy.server";
import { PROVIDER_LABELS, type BankDataProvider, type BankSnapshot } from "./types";

export interface ActiveBankSource {
  provider: BankDataProvider;
  /** Shown under every answer, so it is always clear which source the figures came from. */
  label: string;
}

/**
 * Picks the adapter for the visitor's active source. Only that one source is read:
 * Pluggy and Plaid data are never combined. A source with no connected Sandbox item
 * serves the local demo data.
 */
export function getBankDataProvider(
  config: BankConfig,
  connections: BankConnections,
): ActiveBankSource {
  if (connections.activeSource === "plaid") {
    return {
      provider: createPlaidAdapter(config, connections.plaid),
      label: connections.plaid
        ? `Plaid Sandbox · ${connections.plaid.institution}`
        : `Dados de demonstração · adaptador ${PROVIDER_LABELS.plaid}`,
    };
  }
  return {
    provider: createPluggyAdapter(config, connections.pluggy),
    label: connections.pluggy
      ? `Pluggy Sandbox · ${connections.pluggy.institution}`
      : `Dados de demonstração · adaptador ${PROVIDER_LABELS.pluggy}`,
  };
}

export async function loadSnapshot(provider: BankDataProvider): Promise<BankSnapshot> {
  const [asOf, accounts, transactions] = await Promise.all([
    provider.getReferenceDate(),
    provider.getAccounts(),
    provider.getTransactions(),
  ]);
  return { provider: provider.name, asOf, accounts, transactions };
}
