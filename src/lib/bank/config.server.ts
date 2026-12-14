import type { BankDataMode, BankProviderName } from "./types";

// Server-only configuration. Every value comes from server environment variables
// (see .env.example); none of them may ever use the VITE_ prefix or reach the browser.
export interface BankConfig {
  provider: BankProviderName;
  mode: BankDataMode;
  pluggy: { clientId: string | null; clientSecret: string | null };
  sessionSecret: string | null;
  plaid: { clientId: string | null; secret: string | null; environment: string };
}

/** Call inside a request handler only: process.env is not available at module scope. */
export function readBankConfig(): BankConfig {
  const env = process.env;
  return {
    provider: env["BANK_DATA_PROVIDER"] === "plaid" ? "plaid" : "pluggy",
    mode: env["BANK_DATA_MODE"] === "live" ? "live" : "mock",
    pluggy: {
      clientId: env["PLUGGY_CLIENT_ID"] ?? null,
      clientSecret: env["PLUGGY_CLIENT_SECRET"] ?? null,
    },
    sessionSecret: env["SESSION_SECRET"] ?? null,
    plaid: {
      clientId: env["PLAID_CLIENT_ID"] ?? null,
      secret: env["PLAID_SECRET"] ?? null,
      environment: env["PLAID_ENV"] ?? "sandbox",
    },
  };
}
