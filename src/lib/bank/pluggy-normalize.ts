import { z } from "zod";

import type { AccountType, BankAccount, BankTransaction } from "./types";

// Maps raw Pluggy API payloads to the normalized model shared by every provider.
// Only the fields below leave this file: no credentials, tokens or item ids.

export const pluggyAccountSchema = z.object({
  id: z.string(),
  type: z.string(),
  subtype: z.string().nullish(),
  name: z.string(),
  balance: z.number(),
  currencyCode: z.string().nullish(),
  creditData: z
    .object({
      creditLimit: z.number().nullish(),
      balanceDueDate: z.string().nullish(),
    })
    .nullish(),
});
export type PluggyAccount = z.infer<typeof pluggyAccountSchema>;

export const pluggyTransactionSchema = z.object({
  id: z.string(),
  accountId: z.string(),
  description: z.string(),
  amount: z.number(),
  date: z.string(),
  category: z.string().nullish(),
  currencyCode: z.string().nullish(),
  status: z.string().nullish(),
});
export type PluggyTransaction = z.infer<typeof pluggyTransactionSchema>;

const saoPauloFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Pluggy dates are UTC timestamps; the calendar day is the one in Brazilian time. */
export function saoPauloDate(value: string | Date): string {
  // A date with no time is already a calendar day: shifting it would move it back one day.
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return saoPauloFormat.format(typeof value === "string" ? new Date(value) : value);
}

function toCents(amount: number): number {
  return Math.round(amount * 100);
}

function accountType(raw: PluggyAccount): AccountType {
  if (raw.subtype === "SAVINGS_ACCOUNT") return "savings";
  if (raw.subtype === "CREDIT_CARD" || raw.type === "CREDIT") return "credit_card";
  return "checking";
}

export function normalizePluggyAccount(raw: PluggyAccount, institution: string): BankAccount {
  const type = accountType(raw);
  const card = type === "credit_card";
  const limit = raw.creditData?.creditLimit;
  const due = raw.creditData?.balanceDueDate;
  return {
    id: raw.id,
    name: raw.name,
    institution,
    type,
    currency: raw.currencyCode ?? "BRL",
    // A card's balance is the invoice amount owed, whichever sign Pluggy reports it with.
    balanceCents: card ? Math.abs(toCents(raw.balance)) : toCents(raw.balance),
    creditLimitCents: card && typeof limit === "number" ? toCents(limit) : null,
    dueDate: card && due ? saoPauloDate(due) : null,
  };
}

// Pluggy categories arrive in English; the ones the chat understands get its Portuguese labels.
const CATEGORY_LABELS: [pattern: RegExp, label: string][] = [
  [/salary/i, "Salário"],
  [/credit card payment/i, "Pagamento de cartão"],
  [/transfer/i, "Transferências"],
  [/streaming|subscription/i, "Assinaturas"],
  [/hous|rent|electricity|water|utilit|telecom|internet/i, "Moradia"],
  [/gym|fitness|health|pharmac|hospital/i, "Saúde"],
  [/food|grocer|supermarket|restaurant|eating|delivery/i, "Alimentação"],
  [/transport|taxi|ride|gas station|fuel|parking/i, "Transporte"],
  [/leisure|entertainment|cinema|travel|ticket/i, "Lazer"],
  [/shopping|electronics|clothing|bookstore/i, "Compras"],
];

export function normalizePluggyCategory(category: string | null | undefined): string {
  if (!category) return "Sem categoria";
  return CATEGORY_LABELS.find(([pattern]) => pattern.test(category))?.[1] ?? category;
}

export function normalizePluggyTransaction(raw: PluggyTransaction): BankTransaction {
  const amountCents = toCents(raw.amount);
  return {
    id: raw.id,
    accountId: raw.accountId,
    date: saoPauloDate(raw.date),
    description: raw.description,
    category: normalizePluggyCategory(raw.category),
    currency: raw.currencyCode ?? "BRL",
    amountCents,
    // The sign of the amount decides the direction: Pluggy's own "type" flag is not
    // consistent between bank accounts and cards.
    type: amountCents < 0 ? "debit" : "credit",
  };
}

/** Pending entries (open invoices, scheduled payments) have not moved the balance yet. */
export function isPostedTransaction(raw: PluggyTransaction): boolean {
  return raw.status !== "PENDING";
}
