import { z } from "zod";

import type { BankConfig } from "./config.server";
import {
  pluggyAccountSchema,
  pluggyTransactionSchema,
  type PluggyAccount,
  type PluggyTransaction,
} from "./pluggy-normalize";

// Thin client for the Pluggy REST API. Server-only: the client secret, the API key
// and every response stay here; callers get parsed data, never the raw credentials.

const BASE_URL = "https://api.pluggy.ai";
const MAX_TRANSACTION_PAGES = 10;

export class PluggyNotConfiguredError extends Error {}

export class PluggyApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null,
    where: string,
  ) {
    super(`Pluggy ${where} failed with ${status}${code ? ` ${code}` : ""}`);
  }
}

const errorSchema = z.object({ codeDescription: z.string().nullish() });

async function request<T>(
  where: string,
  path: string,
  schema: z.ZodType<T>,
  init: { method?: string; apiKey?: string; body?: unknown } = {},
): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (init.apiKey) headers["X-API-KEY"] = init.apiKey;
  if (init.body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(`${BASE_URL}${path}`, {
    method: init.method ?? "GET",
    headers,
    signal: AbortSignal.timeout(20_000),
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = errorSchema.safeParse(payload);
    throw new PluggyApiError(
      response.status,
      parsed.success ? (parsed.data.codeDescription ?? null) : null,
      where,
    );
  }
  return schema.parse(payload);
}

/** POST /auth: exchanges the client id and secret for a short-lived API key. */
export async function createPluggyApiKey(config: BankConfig): Promise<string> {
  const { clientId, clientSecret } = config.pluggy;
  if (!clientId || !clientSecret) {
    throw new PluggyNotConfiguredError("PLUGGY_CLIENT_ID / PLUGGY_CLIENT_SECRET are not set");
  }
  const result = await request("auth", "/auth", z.object({ apiKey: z.string().min(1) }), {
    method: "POST",
    body: { clientId, clientSecret },
  });
  return result.apiKey;
}

/** POST /connect_token: the only Pluggy token the browser ever receives (widget-scoped). */
export async function createPluggyConnectToken(apiKey: string): Promise<string> {
  const result = await request(
    "connect_token",
    "/connect_token",
    z.object({ accessToken: z.string().min(1) }),
    { method: "POST", apiKey, body: {} },
  );
  return result.accessToken;
}

export async function listPluggySandboxConnectorIds(apiKey: string): Promise<number[]> {
  const result = await request(
    "connectors",
    "/connectors?sandbox=true",
    z.object({
      results: z.array(z.object({ id: z.number(), isSandbox: z.boolean().nullish() })),
    }),
    { apiKey },
  );
  return result.results.filter((c) => c.isSandbox === true).map((c) => c.id);
}

const itemSchema = z.object({
  id: z.string(),
  status: z.string(),
  connector: z.object({ name: z.string(), isSandbox: z.boolean().nullish() }),
});
export type PluggyItem = z.infer<typeof itemSchema>;

export function getPluggyItem(apiKey: string, itemId: string): Promise<PluggyItem> {
  return request("item", `/items/${encodeURIComponent(itemId)}`, itemSchema, { apiKey });
}

export async function deletePluggyItem(apiKey: string, itemId: string): Promise<void> {
  await request("item delete", `/items/${encodeURIComponent(itemId)}`, z.unknown(), {
    method: "DELETE",
    apiKey,
  });
}

export async function listPluggyAccounts(apiKey: string, itemId: string): Promise<PluggyAccount[]> {
  const result = await request(
    "accounts",
    `/accounts?itemId=${encodeURIComponent(itemId)}`,
    z.object({ results: z.array(pluggyAccountSchema) }),
    { apiKey },
  );
  return result.results;
}

const transactionPageSchema = z.object({
  results: z.array(pluggyTransactionSchema),
  next: z.string().nullish(),
});

/** GET /v2/transactions, following the `next` cursor (a ready-made query string). */
export async function listPluggyTransactions(
  apiKey: string,
  accountId: string,
): Promise<PluggyTransaction[]> {
  const all: PluggyTransaction[] = [];
  let query = `?accountId=${encodeURIComponent(accountId)}`;
  for (let page = 0; page < MAX_TRANSACTION_PAGES; page += 1) {
    const result = await request(
      "transactions",
      `/v2/transactions${query}`,
      transactionPageSchema,
      {
        apiKey,
      },
    );
    all.push(...result.results);
    if (!result.next) return all;
    query = result.next.startsWith("?") ? result.next : `?${result.next}`;
  }
  // Refuse to answer from a truncated history: partial sums would be wrong.
  throw new PluggyApiError(200, "TOO_MANY_PAGES", "transactions");
}
