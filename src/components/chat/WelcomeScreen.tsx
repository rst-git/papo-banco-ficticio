import { ArrowUpRight, FlaskConical } from "lucide-react";

export const SUGGESTED_QUESTIONS = [
  "Qual é o meu saldo total?",
  "Quanto gastei este mês?",
  "Quais foram meus maiores gastos em novembro?",
  "Como está a fatura do meu cartão?",
  "Quanto gastei com alimentação?",
  "Mostre minhas últimas transações",
];

export function WelcomeScreen({
  disabled,
  onPick,
}: {
  disabled: boolean;
  onPick: (question: string) => void;
}) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col px-4 pt-10 pb-6 sm:pt-20">
      <p className="text-xs font-medium tracking-[0.18em] text-muted-foreground uppercase">
        POC Bank
      </p>
      <h1 className="mt-3 font-display text-4xl leading-[1.05] tracking-tight text-balance sm:text-6xl">
        Converse com as suas <span className="text-primary italic">finanças</span>.
      </h1>
      <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">
        Pergunte em linguagem natural sobre saldos, gastos e transações. As respostas usam somente os
        dados disponíveis — nada é inventado.
      </p>

      <div className="mt-6 flex items-start gap-3 rounded-xl border border-warning-foreground/15 bg-warning px-4 py-3 text-warning-foreground">
        <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p className="min-w-0 text-sm leading-relaxed">
          <strong className="font-semibold">Ambiente de demonstração.</strong> Todos os saldos e
          transações são fictícios e nenhuma conta bancária real está conectada.
        </p>
      </div>

      <h2 className="mt-10 text-xs font-medium tracking-[0.18em] text-muted-foreground uppercase">
        Sugestões de perguntas
      </h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {SUGGESTED_QUESTIONS.map((question) => (
          <li key={question}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(question)}
              className="grid h-full w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-3 rounded-xl border border-border bg-card px-4 py-3 text-left text-sm leading-snug transition-colors hover:border-primary/40 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden disabled:opacity-50"
            >
              <span>{question}</span>
              <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
