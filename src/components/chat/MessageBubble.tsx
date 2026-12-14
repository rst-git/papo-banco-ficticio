import { AlertCircle, RotateCcw } from "lucide-react";

import type { ChatMessage } from "@/hooks/use-conversations";

export function MessageBubble({
  message,
  onRetry,
}: {
  message: ChatMessage;
  onRetry?: () => void;
}) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap text-primary-foreground">
          {message.text}
        </p>
      </div>
    );
  }

  if (message.isError) {
    return (
      <div
        role="alert"
        className="max-w-[92%] rounded-2xl rounded-bl-md border border-destructive/30 bg-destructive/5 px-4 py-3 sm:max-w-[85%]"
      >
        <p className="flex items-start gap-2 text-[15px] leading-relaxed text-foreground">
          <AlertCircle className="mt-1 size-4 shrink-0 text-destructive" aria-hidden />
          <span className="min-w-0">{message.text}</span>
        </p>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            Tentar novamente
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="max-w-[92%] rounded-2xl rounded-bl-md border border-border bg-card px-4 py-3 shadow-soft sm:max-w-[85%]">
      <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{message.text}</p>
      {message.rows.length > 0 ? (
        <ul className="mt-3 divide-y divide-border border-t border-border">
          {message.rows.map((row, index) => (
            <li
              key={`${row.label}-${index}`}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{row.label}</p>
                {row.detail ? (
                  <p className="truncate text-xs text-muted-foreground">{row.detail}</p>
                ) : null}
              </div>
              <p className="font-mono text-sm tabular-nums">{row.value}</p>
            </li>
          ))}
        </ul>
      ) : null}
      {message.source ? (
        <p className="mt-2 text-[11px] tracking-wide text-muted-foreground">{message.source}</p>
      ) : null}
    </div>
  );
}

export function TypingBubble() {
  return (
    <div
      role="status"
      aria-label="O assistente está respondendo"
      className="flex w-fit items-center gap-1.5 rounded-2xl rounded-bl-md border border-border bg-card px-4 py-4 shadow-soft"
    >
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="size-1.5 animate-bounce rounded-full bg-muted-foreground"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </div>
  );
}
