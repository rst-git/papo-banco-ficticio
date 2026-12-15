import { z } from "zod";

import type { AccountType, BankAccount, BankTransaction } from "./types";

// Maps raw Plaid API payloads to the normalized model shared by every provider.
// Only the fields below leave this file: no access token, public token or item id.

export const plaidAccountSchema = z.object({
  account_id: z.string(),
  name: z.string(),
  type: z.string(),
  subtype: z.string().nullish(),
  balances: z.object({
    available: z.number().nullish(),
    current: z.number().nullish(),
    limit: z.number().nullish(),
    iso_currency_code: z.string().nullish(),
  }),
});
export type PlaidAccount = z.infer<typeof plaidAccountSchema>;

export const plaidTransactionSchema = z.object({
  transaction_id: z.string(),
  account_id: z.string(),
  amount: z.number(),
  date: z.string(),
  name: z.string().nullish(),
  merchant_name: z.string().nullish(),
  iso_currency_code: z.string().nullish(),
  pending: z.boolean().nullish(),
  personal_finance_category: z
    .object({ primary: z.string().nullish(), detailed: z.string().nullish() })
    .nullish(),
});
export type PlaidTransaction = z.infer<typeof plaidTransactionSchema>;

function toCents(amount: number): number {
  return Math.round(amount * 100);
}

/**
 * The chat model has deposit accounts and credit cards. Loans and investments have no
 * place in it, so they are left out instead of being counted as money in an account.
 */
export function plaidAccountType(raw: PlaidAccount): AccountType | null {
  if (raw.type === "credit") return "credit_card";
  if (raw.type !== "depository") return null;
  return raw.subtype === "checking" || raw.subtype === "cash management" ? "checking" : "savings";
}

export function normalizePlaidAccount(raw: PlaidAccount, institution: string): BankAccount | null {
  const type = plaidAccountType(raw);
  if (!type) return null;
  const card = type === "credit_card";
  const { available, current, limit } = raw.balances;
  // Deposit accounts: what can be spent. Card: the amount owed.
  const balance = card ? (current ?? 0) : (available ?? current ?? 0);
  return {
    id: raw.account_id,
    name: raw.name,
    institution,
    type,
    currency: raw.balances.iso_currency_code ?? "USD",
    balanceCents: card ? Math.abs(toCents(balance)) : toCents(balance),
    creditLimitCents: card && typeof limit === "number" ? toCents(limit) : null,
    // The due date belongs to Plaid's Liabilities product, which this demo does not request.
    dueDate: null,
  };
}

// Plaid's personal finance categories, in the Portuguese labels the chat understands.
const CATEGORY_LABELS: Record<string, string> = {
  INCOME: "Receitas",
  TRANSFER_IN: "Transferências",
  TRANSFER_OUT: "Transferências",
  LOAN_PAYMENTS: "Pagamento de empréstimos",
  BANK_FEES: "Tarifas bancárias",
  ENTERTAINMENT: "Lazer",
  TRAVEL: "Lazer",
  FOOD_AND_DRINK: "Alimentação",
  GENERAL_MERCHANDISE: "Compras",
  HOME_IMPROVEMENT: "Moradia",
  RENT_AND_UTILITIES: "Moradia",
  MEDICAL: "Saúde",
  PERSONAL_CARE: "Saúde",
  TRANSPORTATION: "Transporte",
  GENERAL_SERVICES: "Serviços",
  GOVERNMENT_AND_NON_PROFIT: "Impostos e doações",
};

export function normalizePlaidCategory(raw: PlaidTransaction): string {
  const category = raw.personal_finance_category;
  if (category?.detailed === "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT") return "Pagamento de cartão";
  const primary = category?.primary;
  return (primary ? CATEGORY_LABELS[primary] : undefined) ?? "Sem categoria";
}

export function normalizePlaidTransaction(raw: PlaidTransaction): BankTransaction {
  // Plaid reports money leaving the account as a positive amount: the opposite of the
  // normalized model, where negative = money out.
  const amountCents = -toCents(raw.amount);
  return {
    id: raw.transaction_id,
    accountId: raw.account_id,
    date: raw.date.slice(0, 10),
    description: raw.name ?? raw.merchant_name ?? "Sem descrição",
    category: normalizePlaidCategory(raw),
    currency: raw.iso_currency_code ?? "USD",
    amountCents,
    type: amountCents < 0 ? "debit" : "credit",
  };
}

/** Pending entries have not moved the balance yet. */
export function isPostedPlaidTransaction(raw: PlaidTransaction): boolean {
  return raw.pending !== true;
}
