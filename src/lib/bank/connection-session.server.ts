import { useSession } from "@tanstack/react-start/server";

import type { BankConfig } from "./config.server";
import type { PlaidConnection } from "./plaid.server";
import type { PluggyConnection } from "./pluggy.server";
import type { BankProviderName } from "./types";

// The visitor's connections live in an encrypted, httpOnly cookie: the demo has no
// accounts or database. The browser only ever holds the sealed value, so it can neither
// read nor forge the Pluggy item id or the Plaid access token, and no server response
// ever carries them in the clear.
interface ConnectionSession {
  itemId?: string | null;
  institution?: string | null;
  plaid?: PlaidConnection | null;
  activeSource?: BankProviderName;
}

export interface BankConnections {
  /** The one source every answer reads from; the two are never combined. */
  activeSource: BankProviderName;
  pluggy: PluggyConnection | null;
  plaid: PlaidConnection | null;
}

export class SessionNotConfiguredError extends Error {}

function openSession(config: BankConfig) {
  if (!config.sessionSecret) throw new SessionNotConfiguredError("SESSION_SECRET is not set");
  return useSession<ConnectionSession>({
    password: config.sessionSecret,
    name: "pocbank-connection",
    maxAge: 60 * 60 * 24 * 30,
    // SameSite=None so the cookie also works inside the preview iframe.
    cookie: { sameSite: "none", secure: true, httpOnly: true, path: "/" },
  });
}

/** Without a session secret nothing can be connected: the configured default applies. */
export async function readBankConnections(config: BankConfig): Promise<BankConnections> {
  if (!config.sessionSecret) return { activeSource: config.provider, pluggy: null, plaid: null };
  const { itemId, institution, plaid, activeSource } = (await openSession(config)).data;
  return {
    activeSource:
      activeSource === "plaid" || activeSource === "pluggy" ? activeSource : config.provider,
    pluggy: itemId && institution ? { itemId, institution } : null,
    plaid: plaid?.accessToken && plaid.itemId && plaid.institution ? plaid : null,
  };
}

export async function setActiveSource(config: BankConfig, source: BankProviderName): Promise<void> {
  const session = await openSession(config);
  await session.update({ activeSource: source });
}

/** Connecting a source also makes it the active one. */
export async function savePluggyConnection(
  config: BankConfig,
  connection: PluggyConnection,
): Promise<void> {
  const session = await openSession(config);
  await session.update({
    itemId: connection.itemId,
    institution: connection.institution,
    activeSource: "pluggy",
  });
}

export async function clearPluggyConnection(config: BankConfig): Promise<void> {
  const session = await openSession(config);
  await session.update({ itemId: null, institution: null });
}

export async function savePlaidConnection(
  config: BankConfig,
  connection: PlaidConnection,
): Promise<void> {
  const session = await openSession(config);
  await session.update({ plaid: connection, activeSource: "plaid" });
}

export async function clearPlaidConnection(config: BankConfig): Promise<void> {
  const session = await openSession(config);
  await session.update({ plaid: null });
}
