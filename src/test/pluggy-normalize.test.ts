import { describe, expect, it } from "vitest";

import {
  isPostedTransaction,
  normalizePluggyAccount,
  normalizePluggyTransaction,
} from "@/lib/bank/pluggy-normalize";

const tx = {
  id: "t1",
  accountId: "a1",
  description: "NETFLIX.COM",
  amount: -55.9,
  date: "2026-12-01T02:30:00.000Z",
  category: "Video streaming",
  currencyCode: "BRL",
  status: "POSTED",
};

describe("Pluggy data is normalized without changing its values", () => {
  it("keeps the amount in cents and marks money out as debit", () => {
    const result = normalizePluggyTransaction(tx);
    expect(result.amountCents).toBe(-5590);
    expect(result.type).toBe("debit");
    expect(result.currency).toBe("BRL");
    expect(result.description).toBe("NETFLIX.COM");
  });

  it("marks money in as credit", () => {
    const result = normalizePluggyTransaction({ ...tx, amount: 8500, category: "Salary" });
    expect(result.amountCents).toBe(850000);
    expect(result.type).toBe("credit");
  });

  it("uses the calendar day in Brazilian time", () => {
    expect(normalizePluggyTransaction(tx).date).toBe("2026-11-30");
  });

  it("leaves pending transactions out", () => {
    expect(isPostedTransaction({ ...tx, status: "PENDING" })).toBe(false);
    expect(isPostedTransaction(tx)).toBe(true);
  });

  it("reads a deposit account balance as is", () => {
    const account = normalizePluggyAccount(
      {
        id: "a1",
        type: "BANK",
        subtype: "CHECKING_ACCOUNT",
        name: "Conta Corrente",
        balance: 86727.6,
        currencyCode: "BRL",
        creditData: null,
      },
      "Pluggy Bank",
    );
    expect(account).toMatchObject({
      type: "checking",
      balanceCents: 8672760,
      currency: "BRL",
      institution: "Pluggy Bank",
      creditLimitCents: null,
    });
  });

  it("reads a card's invoice, limit and due date", () => {
    const account = normalizePluggyAccount(
      {
        id: "a2",
        type: "CREDIT",
        subtype: "CREDIT_CARD",
        name: "Mastercard Black",
        balance: -2012.4,
        currencyCode: "BRL",
        creditData: { creditLimit: 300000, balanceDueDate: "2026-12-19" },
      },
      "Pluggy Bank",
    );
    expect(account).toMatchObject({
      type: "credit_card",
      balanceCents: 201240,
      creditLimitCents: 30000000,
      dueDate: "2026-12-19",
    });
  });
});
