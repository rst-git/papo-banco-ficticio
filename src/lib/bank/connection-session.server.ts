import { useSession } from "@tanstack/react-start/server";

import type { BankConfig } from "./config.server";
import type { PluggyConnection } from "./pluggy.server";

// The visitor's Pluggy itemId lives in an encrypted, httpOnly cookie: the demo has no
// accounts, and the browser must never be able to read or forge the item id.
interface ConnectionSession {
  itemId?: string;
  institution?: string;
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

export async function readPluggyConnection(config: BankConfig): Promise<PluggyConnection | null> {
  const session = await openSession(config);
  const { itemId, institution } = session.data;
  return itemId && institution ? { itemId, institution } : null;
}

export async function savePluggyConnection(
  config: BankConfig,
  connection: PluggyConnection,
): Promise<void> {
  const session = await openSession(config);
  await session.update({ itemId: connection.itemId, institution: connection.institution });
}

export async function clearPluggyConnection(config: BankConfig): Promise<void> {
  const session = await openSession(config);
  await session.clear();
}
