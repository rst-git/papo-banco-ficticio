import { Landmark, Loader2 } from "lucide-react";

import type { PluggyConnectPhase } from "@/hooks/use-pluggy-connect";
import type { BankConnectionStatus } from "@/lib/bank-source.functions";
import type { BankProviderName } from "@/lib/bank/types";
import { cn } from "@/lib/utils";

const SOURCES: {
  id: BankProviderName;
  name: string;
  connectLabel: string;
  disconnectLabel: string;
  hint: string;
  phases: Record<Exclude<PluggyConnectPhase, "idle">, string>;
}[] = [
  {
    id: "pluggy",
    name: "Pluggy",
    connectLabel: "Conectar Pluggy Sandbox",
    disconnectLabel: "Desconectar Pluggy",
    hint: "No Pluggy Bank, use usuário user-ok e senha password-ok.",
    phases: {
      starting: "Abrindo o Pluggy Connect…",
      widget: "Aguardando o Pluggy Connect…",
      syncing: "Buscando contas e transações…",
      disconnecting: "Desconectando…",
    },
  },
  {
    id: "plaid",
    name: "Plaid",
    connectLabel: "Conectar Plaid Sandbox",
    disconnectLabel: "Desconectar Plaid",
    hint: "No Plaid Link, use usuário user_good e senha pass_good.",
    phases: {
      starting: "Abrindo o Plaid Link…",
      widget: "Aguardando o Plaid Link…",
      syncing: "Buscando contas e transações…",
      disconnecting: "Desconectando…",
    },
  },
];

interface SourceControls {
  phase: PluggyConnectPhase;
  connect: () => void;
  disconnect: () => void;
}

interface BankConnectionPanelProps {
  status: BankConnectionStatus;
  controls: Record<BankProviderName, SourceControls>;
  switching: boolean;
  onSelectSource: (source: BankProviderName) => void;
}

export function BankConnectionPanel({
  status,
  controls,
  switching,
  onSelectSource,
}: BankConnectionPanelProps) {
  const busy = switching || SOURCES.some((source) => controls[source.id].phase !== "idle");
  const working = SOURCES.find((source) => controls[source.id].phase !== "idle");
  const workingPhase = working ? controls[working.id].phase : "idle";

  return (
    <section
      aria-label="Fonte dos dados"
      className="mx-3 mb-3 rounded-xl border border-sidebar-border bg-sidebar-accent/50 p-3"
    >
      <div className="flex items-center gap-2">
        <Landmark className="size-4 shrink-0 opacity-70" aria-hidden />
        <p className="text-sm font-medium">Fonte dos dados</p>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-sidebar-foreground/60">
        As respostas usam só a fonte ativa. Os saldos de Pluggy e Plaid nunca são somados.
      </p>

      <fieldset disabled={busy} className="mt-3 grid gap-2">
        <legend className="sr-only">Fonte ativa</legend>
        {SOURCES.map((source) => {
          const info = status[source.id];
          const active = status.activeSource === source.id;
          const control = controls[source.id];
          return (
            <div
              key={source.id}
              className={cn(
                "rounded-lg border p-2.5 transition-colors",
                active ? "border-sidebar-ring bg-sidebar" : "border-sidebar-border",
              )}
            >
              <label className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-2">
                <input
                  type="radio"
                  name="bank-source"
                  value={source.id}
                  checked={active}
                  onChange={() => onSelectSource(source.id)}
                  className="mt-0.5 size-4 accent-sidebar-primary"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">
                    {source.name}{" "}
                    {active ? (
                      <span className="ml-1 text-[11px] font-normal text-sidebar-foreground/60">
                        fonte ativa
                      </span>
                    ) : null}
                  </span>
                  <span className="block truncate text-xs text-sidebar-foreground/60">
                    {info.connected
                      ? `Sandbox conectado · ${info.institution ?? "conta de teste"}`
                      : "Dados de demonstração"}
                  </span>
                </span>
              </label>
              <button
                type="button"
                onClick={info.connected ? control.disconnect : control.connect}
                className="mt-2 flex w-full items-center justify-center rounded-md border border-sidebar-border px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-sidebar-ring focus-visible:outline-hidden disabled:opacity-60"
              >
                {info.connected ? source.disconnectLabel : source.connectLabel}
              </button>
              {info.connected ? null : (
                <p className="mt-1.5 text-[11px] leading-relaxed text-sidebar-foreground/55">
                  {source.hint}
                </p>
              )}
            </div>
          );
        })}
      </fieldset>

      <p
        role="status"
        className="mt-2 flex items-center gap-1.5 text-xs text-sidebar-foreground/70 empty:hidden"
      >
        {working && workingPhase !== "idle" ? (
          <>
            <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />
            {working.phases[workingPhase]}
          </>
        ) : switching ? (
          <>
            <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />
            Trocando a fonte ativa…
          </>
        ) : null}
      </p>
    </section>
  );
}
