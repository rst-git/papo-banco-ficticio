import { z } from "zod";

import type { BankConfig } from "./config.server";
import {
  plaidAccountSchema,
  plaidTransactionSchema,
  type PlaidAccount,
  type PlaidTransaction,
} from "./plaid-normalize";

// Thin client for the Plaid REST API. Server-only: the client id, the secret and the
// access token stay here; callers get parsed data, never the raw credentials.

const MAX_SYNC_PAGES = 20;
const READY_ATTEMPTS = 8;
const READY_DELAY_MS = 1500;

export class PlaidNotConfiguredError extends Error {}

export class PlaidApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null,
    where: string,
  ) {
    super(`Plaid ${where} failed with ${status}${code ? ` ${code}` : ""}`);
  }
}

const errorSchema = z.object({ error_code: z.string().nullish() });

async function request<T>(
  config: BankConfig,
  where: string,
  path: string,
  schema: z.ZodType<T>,
  body: Record<string, unknown>,
): Promise<T> {
  const { clientId, secret, environment } = config.plaid;
  if (!clientId || !secret) {
    throw new PlaidNotConfiguredError("PLAID_CLIENT_ID / PLAID_SECRET are not set");
  }
  // The demo must never read a real bank: only Plaid's Sandbox host is ever called.
  if (environment !== "sandbox") {
    throw new PlaidNotConfiguredError("PLAID_ENV must be sandbox");
  }
  const response = await fetch(`https://sandbox.plaid.com${path}`, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({ client_id: clientId, secret, ...body }),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = errorSchema.safeParse(payload);
    throw new PlaidApiError(
      response.status,
      parsed.success ? (parsed.data.error_code ?? null) : null,
      where,
    );
  }
  return schema.parse(payload);
}

/** POST /link/token/create: the only Plaid token the browser ever receives (Link-scoped). */
export async function createPlaidLinkToken(
  config: BankConfig,
  clientUserId: string,
): Promise<string> {
  const result = await request(
    config,
    "link token",
    "/link/token/create",
    z.object({ link_token: z.string().min(1) }),
    {
      client_name: "POC Bank",
      language: "pt",
      country_codes: ["US"],
      products: ["transactions"],
      user: { client_user_id: clientUserId },
    },
  );
  return result.link_token;
}

/** POST /item/public_token/exchange: turns Link's public_token into the access token. */
export async function exchangePlaidPublicToken(
  config: BankConfig,
  publicToken: string,
): Promise<{ accessToken: string; itemId: string }> {
  const result = await request(
    config,
    "public token exchange",
    "/item/public_token/exchange",
    z.object({ access_token: z.string().min(1), item_id: z.string().min(1) }),
    { public_token: publicToken },
  );
  return { accessToken: result.access_token, itemId: result.item_id };
}

export async function getPlaidInstitutionName(
  config: BankConfig,
  accessToken: string,
): Promise<string> {
  const result = await request(
    config,
    "item",
    "/item/get",
    z.object({ item: z.object({ institution_name: z.string().nullish() }) }),
    { access_token: accessToken },
  );
  return result.item.institution_name ?? "Instituição de teste";
}

export async function removePlaidItem(config: BankConfig, accessToken: string): Promise<void> {
  await request(config, "item remove", "/item/remove", z.unknown(), {
    access_token: accessToken,
  });
}

export async function listPlaidAccounts(
  config: BankConfig,
  accessToken: string,
): Promise<PlaidAccount[]> {
  const result = await request(
    config,
    "accounts",
    "/accounts/get",
    z.object({ accounts: z.array(plaidAccountSchema) }),
    { access_token: accessToken },
  );
  return result.accounts;
}

const syncPageSchema = z.object({
  added: z.array(plaidTransactionSchema),
  next_cursor: z.string(),
  has_more: z.boolean(),
  transactions_update_status: z.string().nullish(),
});

async function syncOnce(
  config: BankConfig,
  accessToken: string,
): Promise<{ transactions: PlaidTransaction[]; ready: boolean }> {
  const transactions: PlaidTransaction[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_SYNC_PAGES; page += 1) {
    const result: z.infer<typeof syncPageSchema> = await request(
      config,
      "transactions",
      "/transactions/sync",
      syncPageSchema,
      { access_token: accessToken, count: 500, ...(cursor ? { cursor } : {}) },
    );
    transactions.push(...result.added);
    if (!result.has_more) {
      const status = result.transactions_update_status ?? "";
      return { transactions, ready: transactions.length > 0 || status.endsWith("_COMPLETE") };
    }
    cursor = result.next_cursor;
  }
  // Refuse to answer from a truncated history: partial sums would be wrong.
  throw new PlaidApiError(200, "TOO_MANY_PAGES", "transactions");
}

/**
 * POST /transactions/sync from the start of the item's history. Right after Link,
 * Plaid is still fetching the first transactions: `waitUntilReady` polls for them.
 */
export async function listPlaidTransactions(
  config: BankConfig,
  accessToken: string,
  waitUntilReady: boolean,
): Promise<PlaidTransaction[]> {
  const attempts = waitUntilReady ? READY_ATTEMPTS : 1;
  let latest: PlaidTransaction[] = [];
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const result = await syncOnce(config, accessToken);
    latest = result.transactions;
    if (result.ready) break;
    if (attempt < attempts - 1) {
      await new Promise((resolve) => setTimeout(resolve, READY_DELAY_MS));
    }
  }
  return latest;
}
