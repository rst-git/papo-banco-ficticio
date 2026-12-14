import type { BankAccount, BankTransaction } from "./types";

// Fictional demo data. Nothing here belongs to a real person or account.
export const MOCK_REFERENCE_DATE = "2026-12-14";

export const MOCK_ACCOUNTS: BankAccount[] = [
  {
    id: "acc_checking",
    name: "Conta Corrente",
    institution: "POC Bank",
    type: "checking",
    currency: "BRL",
    balanceCents: 481237,
    creditLimitCents: null,
    dueDate: null,
  },
  {
    id: "acc_savings",
    name: "Poupança",
    institution: "POC Bank",
    type: "savings",
    currency: "BRL",
    balanceCents: 1250000,
    creditLimitCents: null,
    dueDate: null,
  },
  {
    id: "acc_card",
    name: "Cartão de Crédito",
    institution: "POC Bank",
    type: "credit_card",
    currency: "BRL",
    balanceCents: 194680,
    creditLimitCents: 800000,
    dueDate: "2026-12-20",
  },
];

type Row = [date: string, description: string, category: string, cents: number, account: string];

const ROWS: Row[] = [
  ["2026-12-14", "Streaming de música", "Assinaturas", -2190, "acc_card"],
  ["2026-12-13", "Padaria Trigo Dourado", "Alimentação", -2350, "acc_checking"],
  ["2026-12-12", "Loja de eletrônicos Conecta", "Compras", -45900, "acc_card"],
  ["2026-12-11", "Cinema Estação", "Lazer", -5400, "acc_card"],
  ["2026-12-10", "Internet fibra", "Moradia", -11990, "acc_checking"],
  ["2026-12-09", "Pix recebido — Marina (reembolso)", "Transferências", 12000, "acc_checking"],
  ["2026-12-08", "Posto Avenida", "Transporte", -21000, "acc_card"],
  ["2026-12-07", "Farmácia Vida", "Saúde", -6420, "acc_card"],
  ["2026-12-06", "Restaurante Sabor da Casa", "Alimentação", -8650, "acc_card"],
  ["2026-12-05", "Streaming de vídeo", "Assinaturas", -3990, "acc_card"],
  ["2026-12-05", "App de transporte", "Transporte", -2780, "acc_card"],
  ["2026-12-04", "Conta de luz", "Moradia", -18990, "acc_checking"],
  ["2026-12-03", "Supermercado Bom Preço", "Alimentação", -38745, "acc_card"],
  ["2026-12-02", "Aluguel", "Moradia", -220000, "acc_checking"],
  ["2026-12-01", "Salário — Empresa Demo Ltda", "Salário", 850000, "acc_checking"],
  ["2026-11-28", "Pix enviado — João", "Transferências", -15000, "acc_checking"],
  ["2026-11-25", "Livraria Página Um", "Compras", -9870, "acc_card"],
  ["2026-11-22", "Ingressos — show", "Lazer", -18000, "acc_card"],
  ["2026-11-20", "Rendimento da poupança", "Rendimentos", 7312, "acc_savings"],
  ["2026-11-18", "Posto Avenida", "Transporte", -19500, "acc_card"],
  ["2026-11-15", "Restaurante Sabor da Casa", "Alimentação", -12480, "acc_card"],
  ["2026-11-12", "Academia Movimento", "Saúde", -12990, "acc_checking"],
  ["2026-11-10", "Internet fibra", "Moradia", -11990, "acc_checking"],
  ["2026-11-08", "Conta de luz", "Moradia", -17540, "acc_checking"],
  ["2026-11-05", "Supermercado Bom Preço", "Alimentação", -41230, "acc_card"],
  ["2026-11-02", "Aluguel", "Moradia", -220000, "acc_checking"],
  ["2026-11-01", "Salário — Empresa Demo Ltda", "Salário", 850000, "acc_checking"],
];

export const MOCK_TRANSACTIONS: BankTransaction[] = ROWS.map(
  ([date, description, category, amountCents, accountId], index) => ({
    id: `tx_${String(index + 1).padStart(3, "0")}`,
    accountId,
    date,
    description,
    category,
    currency: "BRL",
    amountCents,
    type: amountCents < 0 ? "debit" : "credit",
  }),
);
