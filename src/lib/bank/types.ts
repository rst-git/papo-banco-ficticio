// Normalized bank data model shared by every provider adapter.
// Money is always integer cents; dates are ISO "YYYY-MM-DD" strings.

export type BankProviderName = "pluggy" | "plaid";
export type BankDataMode = "mock" | "live";
export type AccountType = "checking" | "savings" | "credit_card";
export type TransactionType = "debit" | "credit";

export interface BankAccount {
  id: string;
  name: string;
  institution: string;
  type: AccountType;
  /** ISO currency code, e.g. "BRL". */
  currency: string;
  /** Deposit accounts: available balance. Credit card: current invoice amount. */
  balanceCents: number;
  creditLimitCents: number | null;
  dueDate: string | null;
}

export interface BankTransaction {
  id: string;
  accountId: string;
  date: string;
  description: string;
  category: string;
  currency: string;
  /** Negative = money out, positive = money in. */
  amountCents: number;
  /** "debit" = money out, "credit" = money in; always agrees with the sign of amountCents. */
  type: TransactionType;
}

export interface BankSnapshot {
  /** Which provider every account and transaction in this snapshot came from. */
  provider: BankProviderName;
  /** Date the data refers to; "today" for every relative period in answers. */
  asOf: string;
  accounts: BankAccount[];
  transactions: BankTransaction[];
}

/** Contract every bank data source (Pluggy, Plaid, ...) must fulfil. */
export interface BankDataProvider {
  readonly name: BankProviderName;
  readonly mode: BankDataMode;
  getReferenceDate(): Promise<string>;
  getAccounts(): Promise<BankAccount[]>;
  getTransactions(): Promise<BankTransaction[]>;
}

export const PROVIDER_LABELS: Record<BankProviderName, string> = {
  pluggy: "Pluggy",
  plaid: "Plaid",
};
