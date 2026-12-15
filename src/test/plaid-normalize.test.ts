import { describe, expect, it } from "vitest";

import { buildFinanceAnswer } from "@/lib/bank/finance-answer";
import {
  isPostedPlaidTransaction,
  normalizePlaidAccount,
  normalizePlaidTransaction,
} from "@/lib/bank/plaid-normalize";

const tx = {
  transaction_id: "t1",
  account_id: "a1",
  amount: 5.4,
  date: "2026-12-10",
  name: "Uber 063015 SF**POOL**",
  iso_currency_code: "USD",
  pending: false,
  personal_finance_category: { primary: "TRANSPORTATION", detailed: "TRANSPORTATION_TAXIS" },
};

const checking = {
  account_id: "a1",
  name: "Plaid Checking",
  type: "depository",
  subtype: "checking",
  balances: { available: 100, current: 110, limit: null, iso_currency_code: "USD" },
};

describe("Plaid data is normalized to the same model as Pluggy", () => {
  it("turns Plaid's positive amount for money out into a negative debit", () => {
    const result = normalizePlaidTransaction(tx);
    expect(result.amountCents).toBe(-540);
    expect(result.type).toBe("debit");
    expect(result.currency).toBe("USD");
    expect(result.date).toBe("2026-12-10");
    expect(result.category).toBe("Transporte");
  });

  it("marks money in as credit", () => {
    const result = normalizePlaidTransaction({ ...tx, amount: -500 });
    expect(result.amountCents).toBe(50000);
    expect(result.type).toBe("credit");
  });

  it("leaves pending transactions out", () => {
    expect(isPostedPlaidTransaction({ ...tx, pending: true })).toBe(false);
  });

  it("uses the available balance of a deposit account, in its own currency", () => {
    const account = normalizePlaidAccount(checking, "First Platypus Bank");
    expect(account?.balanceCents).toBe(10000);
    expect(account?.currency).toBe("USD");
    expect(account?.type).toBe("checking");
  });

  it("reads a credit card's balance as the amount owed, with its limit", () => {
    const card = normalizePlaidAccount(
      {
        account_id: "c1",
        name: "Plaid Credit Card",
        type: "credit",
        subtype: "credit card",
        balances: { available: null, current: 410, limit: 2000, iso_currency_code: "USD" },
      },
      "First Platypus Bank",
    );
    expect(card?.type).toBe("credit_card");
    expect(card?.balanceCents).toBe(41000);
    expect(card?.creditLimitCents).toBe(200000);
  });

  it("leaves loans and investments out instead of counting them as account balance", () => {
    const loan = { ...checking, type: "loan", subtype: "mortgage" };
    expect(normalizePlaidAccount(loan, "X")).toBeNull();
    expect(
      normalizePlaidAccount({ ...checking, type: "investment", subtype: "ira" }, "X"),
    ).toBeNull();
  });

  it("answers in the source's currency, never relabelled as reais", () => {
    const account = normalizePlaidAccount(checking, "First Platypus Bank");
    if (!account) throw new Error("account expected");
    const result = buildFinanceAnswer("Qual é o meu saldo?", {
      provider: "plaid",
      asOf: "2026-12-15",
      accounts: [account],
      transactions: [],
    });
    expect(result.text).toContain("US$");
    expect(result.text).not.toContain("R$");
  });
});
