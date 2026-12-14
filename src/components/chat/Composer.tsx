import { ArrowUp } from "lucide-react";
import { useState, type FormEvent, type KeyboardEvent } from "react";

export function Composer({ disabled, onSend }: { disabled: boolean; onSend: (q: string) => void }) {
  const [value, setValue] = useState("");
  const canSend = !disabled && value.trim().length > 0;

  const submit = () => {
    if (!canSend) return;
    onSend(value);
    setValue("");
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <form
      onSubmit={onSubmit}
      className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 rounded-2xl border border-border bg-card p-2 shadow-soft focus-within:border-ring"
    >
      <label htmlFor="pergunta" className="sr-only">
        Sua pergunta
      </label>
      <textarea
        id="pergunta"
        rows={1}
        maxLength={500}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Pergunte sobre saldos, gastos ou transações…"
        className="max-h-40 min-h-10 resize-none bg-transparent px-3 py-2 text-[15px] leading-relaxed outline-hidden placeholder:text-muted-foreground field-sizing-content"
      />
      <button
        type="submit"
        disabled={!canSend}
        aria-label="Enviar pergunta"
        className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground transition-opacity hover:opacity-90 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden disabled:opacity-35"
      >
        <ArrowUp className="size-4" aria-hidden />
      </button>
    </form>
  );
}
