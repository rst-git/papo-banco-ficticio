import type { BankAccount, BankSnapshot, BankTransaction } from "./types";

// Deterministic answer engine. Every figure it returns is read or summed from the
// snapshot it receives; when a question is not covered by that data it says so
// instead of guessing. A future AI model plugs in behind the same contract.

export interface AnswerRow {
  label: string;
  detail: string | null;
  value: string;
}

export interface FinanceAnswer {
  text: string;
  rows: AnswerRow[];
  /** False when the question could not be answered from the data. */
  grounded: boolean;
}

export const FALLBACK_TEXT =
  "Não encontrei essa informação nos dados de demonstração disponíveis, então prefiro não chutar. Posso responder sobre saldos, gastos por mês ou categoria, receitas, fatura do cartão e últimas transações.";

const MONTHS = [
  "janeiro",
  "fevereiro",
  "marco",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];
const MONTH_LABELS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  Alimentação: ["alimentacao", "mercado", "supermercado", "restaurante", "comida", "padaria"],
  Transporte: ["transporte", "combustivel", "gasolina", "posto", "corrida"],
  Moradia: ["moradia", "aluguel", "luz", "energia", "internet", "casa"],
  Lazer: ["lazer", "cinema", "show", "ingresso", "diversao"],
  Saúde: ["saude", "farmacia", "academia", "remedio"],
  Assinaturas: ["assinatura", "assinaturas", "streaming"],
  Compras: ["eletronico", "eletronicos", "livraria", "livro", "livros"],
  Transferências: ["pix", "transferencia", "transferencias"],
};

/** Formats cents in the currency the provider reported: a US$ amount is never shown as R$. */
export function formatMoney(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(cents / 100);
  } catch {
    return `${currency} ${(cents / 100).toFixed(2)}`;
  }
}

export function formatBRL(cents: number): string {
  return formatMoney(cents, "BRL");
}

/** A snapshot holds one source at a time, so its accounts share one currency. */
function snapshotCurrency(snapshot: BankSnapshot): string {
  return snapshot.accounts[0]?.currency ?? snapshot.transactions[0]?.currency ?? "BRL";
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function shortDate(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

function longDate(iso: string): string {
  return `${shortDate(iso)}/${iso.slice(0, 4)}`;
}

interface Period {
  key: string;
  label: string;
  explicit: boolean;
}

function makePeriod(year: number, month: number, explicit: boolean): Period {
  return {
    key: `${year}-${String(month).padStart(2, "0")}`,
    label: `${MONTH_LABELS[month - 1] ?? ""} de ${year}`,
    explicit,
  };
}

function resolvePeriod(q: string, asOf: string): Period {
  const year = Number(asOf.slice(0, 4));
  const month = Number(asOf.slice(5, 7));
  if (/\b(mes passado|ultimo mes|mes anterior)\b/.test(q)) {
    return month === 1 ? makePeriod(year - 1, 12, true) : makePeriod(year, month - 1, true);
  }
  for (const [index, name] of MONTHS.entries()) {
    if (new RegExp(`\\b${name}\\b`).test(q)) {
      const named = index + 1;
      return makePeriod(named > month ? year - 1 : year, named, true);
    }
  }
  return makePeriod(year, month, /\b(este|esse|neste|nesse) mes\b|\bmes atual\b/.test(q));
}

function detectCategory(q: string): string | null {
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some((word) => new RegExp(`\\b${word}\\b`).test(q))) return category;
  }
  return null;
}

function inPeriod(transactions: BankTransaction[], period: Period): BankTransaction[] {
  return transactions.filter((t) => t.date.startsWith(period.key));
}

function byDateDesc(a: BankTransaction, b: BankTransaction): number {
  return b.date.localeCompare(a.date);
}

function sum(transactions: BankTransaction[]): number {
  return transactions.reduce((total, t) => total + t.amountCents, 0);
}

function transactionRow(t: BankTransaction): AnswerRow {
  return {
    label: t.description,
    detail: `${shortDate(t.date)} · ${t.category}`,
    value: formatMoney(t.amountCents, t.currency),
  };
}

function answer(text: string, rows: AnswerRow[] = []): FinanceAnswer {
  return { text, rows, grounded: true };
}

function cardAnswer(accounts: BankAccount[]): FinanceAnswer {
  const card = accounts.find((a) => a.type === "credit_card");
  if (!card) return answer("Não há cartão de crédito nos dados disponíveis.");
  const rows: AnswerRow[] = [
    {
      label: "Fatura atual",
      detail: card.name,
      value: formatMoney(card.balanceCents, card.currency),
    },
  ];
  if (card.creditLimitCents !== null) {
    rows.push(
      {
        label: "Limite total",
        detail: null,
        value: formatMoney(card.creditLimitCents, card.currency),
      },
      {
        label: "Limite disponível",
        detail: null,
        value: formatMoney(card.creditLimitCents - card.balanceCents, card.currency),
      },
    );
  }
  if (card.dueDate) rows.push({ label: "Vencimento", detail: null, value: longDate(card.dueDate) });
  const due = card.dueDate ? `, com vencimento em ${longDate(card.dueDate)}` : "";
  return answer(
    `A fatura atual do seu cartão está em ${formatMoney(card.balanceCents, card.currency)}${due}.`,
    rows,
  );
}

function balanceAnswer(q: string, snapshot: BankSnapshot): FinanceAnswer {
  let accounts = snapshot.accounts.filter((a) => a.type !== "credit_card");
  if (/\bpoupanca\b/.test(q)) accounts = accounts.filter((a) => a.type === "savings");
  else if (/\bcorrente\b/.test(q)) accounts = accounts.filter((a) => a.type === "checking");
  if (accounts.length === 0) return answer("Não há contas com saldo nos dados disponíveis.");
  const total = accounts.reduce((acc, a) => acc + a.balanceCents, 0);
  const rows = accounts.map((a) => ({
    label: a.name,
    detail: a.institution,
    value: formatMoney(a.balanceCents, a.currency),
  }));
  const [only] = accounts;
  const text =
    accounts.length === 1 && only
      ? `O saldo da sua ${only.name} é ${formatMoney(total, snapshotCurrency(snapshot))} (posição em ${longDate(snapshot.asOf)}).`
      : `Seu saldo total em contas é ${formatMoney(total, snapshotCurrency(snapshot))} (posição em ${longDate(snapshot.asOf)}).`;
  return answer(text, rows);
}

function incomeAnswer(snapshot: BankSnapshot, period: Period): FinanceAnswer {
  const credits = inPeriod(snapshot.transactions, period)
    .filter((t) => t.amountCents > 0)
    .sort(byDateDesc);
  if (credits.length === 0) return answer(`Não encontrei entradas em ${period.label} nos dados.`);
  return answer(
    `Em ${period.label}, você recebeu ${formatMoney(sum(credits), snapshotCurrency(snapshot))}.`,
    credits.map(transactionRow),
  );
}

function topSpendingAnswer(snapshot: BankSnapshot, period: Period): FinanceAnswer {
  const debits = inPeriod(snapshot.transactions, period)
    .filter((t) => t.amountCents < 0)
    .sort((a, b) => a.amountCents - b.amountCents)
    .slice(0, 5);
  if (debits.length === 0) return answer(`Não encontrei gastos em ${period.label} nos dados.`);
  return answer(`Estes foram seus maiores gastos em ${period.label}:`, debits.map(transactionRow));
}

function spendingAnswer(
  snapshot: BankSnapshot,
  period: Period,
  category: string | null,
): FinanceAnswer {
  const debits = inPeriod(snapshot.transactions, period).filter((t) => t.amountCents < 0);
  if (category) {
    const matches = debits.filter((t) => t.category === category).sort(byDateDesc);
    if (matches.length === 0) {
      return answer(`Não encontrei gastos com ${category} em ${period.label} nos dados.`);
    }
    return answer(
      `Em ${period.label}, você gastou ${formatMoney(-sum(matches), snapshotCurrency(snapshot))} com ${category}.`,
      matches.map(transactionRow),
    );
  }
  if (debits.length === 0) return answer(`Não encontrei gastos em ${period.label} nos dados.`);
  const totals = new Map<string, number>();
  for (const t of debits) totals.set(t.category, (totals.get(t.category) ?? 0) - t.amountCents);
  const rows = [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([label, cents]) => ({
      label,
      detail: null,
      value: formatMoney(cents, snapshotCurrency(snapshot)),
    }));
  return answer(
    `Em ${period.label}, você gastou ${formatMoney(-sum(debits), snapshotCurrency(snapshot))} no total.`,
    rows,
  );
}

function transactionsAnswer(snapshot: BankSnapshot, period: Period): FinanceAnswer {
  const source = period.explicit ? inPeriod(snapshot.transactions, period) : snapshot.transactions;
  const latest = [...source].sort(byDateDesc).slice(0, 8);
  if (latest.length === 0) return answer(`Não encontrei transações em ${period.label} nos dados.`);
  const text = period.explicit
    ? `Estas são as transações mais recentes de ${period.label}:`
    : "Estas são suas transações mais recentes:";
  return answer(text, latest.map(transactionRow));
}

function accountsAnswer(snapshot: BankSnapshot): FinanceAnswer {
  if (snapshot.accounts.length === 0) return answer("Não há contas nos dados disponíveis.");
  return answer(
    "Estas são as contas disponíveis nos dados:",
    snapshot.accounts.map((a) => ({
      label: a.name,
      detail: a.institution,
      value: formatMoney(a.balanceCents, a.currency),
    })),
  );
}

export function buildFinanceAnswer(question: string, snapshot: BankSnapshot): FinanceAnswer {
  const q = normalize(question);
  const period = resolvePeriod(q, snapshot.asOf);
  const category = detectCategory(q);

  if (/\b(fatura|cartao|limite)\b/.test(q)) return cardAnswer(snapshot.accounts);
  if (/receb|receita|salario|entrada|renda|ganhei/.test(q)) return incomeAnswer(snapshot, period);
  if (/\bmaior(es)?\b/.test(q) && /gast|despes|compra|transac/.test(q)) {
    return topSpendingAnswer(snapshot, period);
  }
  if (/gast|despes|saida|paguei|custo/.test(q) || category) {
    return spendingAnswer(snapshot, period, category);
  }
  if (/saldo|quanto tenho|dinheiro/.test(q)) return balanceAnswer(q, snapshot);
  if (/transac|extrato|moviment|lancament/.test(q)) return transactionsAnswer(snapshot, period);
  if (/\bcontas?\b/.test(q)) return accountsAnswer(snapshot);

  return { text: FALLBACK_TEXT, rows: [], grounded: false };
}
