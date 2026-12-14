import { describe, expect, it } from "vitest";

import { buildFinanceAnswer, FALLBACK_TEXT, formatBRL } from "@/lib/bank/finance-answer";
import type { BankSnapshot } from "@/lib/bank/types";

const snapshot: BankSnapshot = {
  provider: "pluggy",
  asOf: "2026-12-14",
  accounts: [
    {
      id: "a",
      name: "Conta Corrente",
      institution: "X",
      type: "checking",
      currency: "BRL",
      balanceCents: 100000,
      creditLimitCents: null,
      dueDate: null,
    },
    {
      id: "b",
      name: "Poupança",
      institution: "X",
      type: "savings",
      currency: "BRL",
      balanceCents: 250050,
      creditLimitCents: null,
      dueDate: null,
    },
    {
      id: "c",
      name: "Cartão",
      institution: "X",
      type: "credit_card",
      currency: "BRL",
      balanceCents: 30000,
      creditLimitCents: 100000,
      dueDate: "2026-12-20",
    },
  ],
  transactions: [
    {
      id: "1",
      accountId: "a",
      date: "2026-12-03",
      description: "Mercado",
      category: "Alimentação",
      currency: "BRL",
      amountCents: -5000,
      type: "debit",
    },
    {
      id: "2",
      accountId: "a",
      date: "2026-12-05",
      description: "Aluguel",
      category: "Moradia",
      currency: "BRL",
      amountCents: -20000,
      type: "debit",
    },
    {
      id: "3",
      accountId: "a",
      date: "2026-12-01",
      description: "Salário",
      category: "Salário",
      currency: "BRL",
      amountCents: 90000,
      type: "credit",
    },
    {
      id: "4",
      accountId: "a",
      date: "2026-11-10",
      description: "Padaria",
      category: "Alimentação",
      currency: "BRL",
      amountCents: -1234,
      type: "debit",
    },
  ],
};

describe("finance answers use only the provided data", () => {
  it("reports the total balance as the sum of deposit accounts, without the card", () => {
    const result = buildFinanceAnswer("Qual é o meu saldo total?", snapshot);
    expect(result.text).toContain(formatBRL(350050));
    expect(result.rows).toHaveLength(2);
  });

  it("sums this month's spending and ignores income and other months", () => {
    const result = buildFinanceAnswer("Quanto gastei este mês?", snapshot);
    expect(result.text).toContain(formatBRL(25000));
  });

  it("sums spending for a named category and month", () => {
    const result = buildFinanceAnswer("Quanto gastei com alimentação em novembro?", snapshot);
    expect(result.text).toContain(formatBRL(1234));
    expect(result.text).toContain("novembro de 2026");
  });

  it("reads the card invoice from the data", () => {
    const result = buildFinanceAnswer("Como está a fatura do meu cartão?", snapshot);
    expect(result.text).toContain(formatBRL(30000));
  });

  it("says nothing was found for a period with no data instead of inventing values", () => {
    const result = buildFinanceAnswer("Quanto gastei em março?", snapshot);
    expect(result.text).toContain("Não encontrei");
    expect(result.rows).toHaveLength(0);
  });

  it("declines questions the data cannot answer, with no figures", () => {
    const result = buildFinanceAnswer("Qual ação devo comprar amanhã?", snapshot);
    expect(result.grounded).toBe(false);
    expect(result.text).toBe(FALLBACK_TEXT);
    expect(result.text).not.toMatch(/R\$/);
    expect(result.rows).toHaveLength(0);
  });
});
