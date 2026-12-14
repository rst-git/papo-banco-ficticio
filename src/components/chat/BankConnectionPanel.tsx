import { Landmark, Loader2 } from "lucide-react";

import type { PluggyConnectPhase } from "@/hooks/use-pluggy-connect";

const PHASE_LABELS: Record<Exclude<PluggyConnectPhase, "idle">, string> = {
  starting: "Abrindo o Pluggy Connect…",
  widget: "Aguardando o Pluggy Connect…",
  syncing: "Buscando contas e transações…",
  disconnecting: "Desconectando…",
};

interface BankConnectionPanelProps {
  connected: boolean;
  institution: string | null;
  phase: PluggyConnectPhase;
  onConnect: () => void;
  onDisconnect: () => void;
}

export function BankConnectionPanel({
  connected,
  institution,
  phase,
  onConnect,
  onDisconnect,
}: BankConnectionPanelProps) {
  const busy = phase !== "idle";
  return (
    <section
      aria-label="Fonte dos dados"
      className="mx-3 mb-3 rounded-xl border border-sidebar-border bg-sidebar-accent/50 p-3"
    >
      <div className="flex items-start gap-2">
        <Landmark className="mt-0.5 size-4 shrink-0 opacity-70" aria-hidden />
        <div className="min-w-0">
          <p className="text-sm font-medium">
            {connected ? "Pluggy Sandbox conectado" : "Dados de demonstração"}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-sidebar-foreground/60">
            {connected
              ? `Respostas com os dados de teste de ${institution ?? "sua conta"}.`
              : "Conecte uma conta de teste do Pluggy. No Pluggy Bank, use usuário user-ok e senha password-ok."}
          </p>
        </div>
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={connected ? onDisconnect : onConnect}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-sidebar-border px-3 py-2 text-sm font-medium transition-colors hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-sidebar-ring focus-visible:outline-hidden disabled:opacity-60"
      >
        {connected ? "Desconectar conta de teste" : "Conectar conta Sandbox"}
      </button>

      <p
        role="status"
        className="mt-2 flex items-center gap-1.5 text-xs text-sidebar-foreground/70 empty:hidden"
      >
        {busy ? (
          <>
            <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />
            {PHASE_LABELS[phase]}
          </>
        ) : null}
      </p>
    </section>
  );
}
