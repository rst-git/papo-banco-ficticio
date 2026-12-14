import { MessageSquare, Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";

import type { Conversation } from "@/hooks/use-conversations";
import { cn } from "@/lib/utils";

interface ChatSidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  onNew: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  connection: ReactNode;
}

export function ChatSidebar({
  conversations,
  activeId,
  onNew,
  onSelect,
  onDelete,
  connection,
}: ChatSidebarProps) {
  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="px-5 pt-6 pb-4">
        <p className="font-display text-2xl leading-none tracking-tight">
          POC <span className="text-highlight italic">Bank</span>
        </p>
        <p className="mt-1.5 text-xs text-sidebar-foreground/60">Assistente financeiro · demo</p>
      </div>

      <div className="px-3">
        <button
          type="button"
          onClick={onNew}
          className="flex w-full items-center gap-2 rounded-lg bg-highlight px-3 py-2.5 text-sm font-semibold text-highlight-foreground transition-opacity hover:opacity-90 focus-visible:ring-3 focus-visible:ring-sidebar-ring focus-visible:outline-hidden"
        >
          <Plus className="size-4 shrink-0" aria-hidden />
          Nova conversa
        </button>
      </div>

      <p className="px-5 pt-6 pb-2 text-[11px] font-medium tracking-[0.14em] text-sidebar-foreground/50 uppercase">
        Conversas
      </p>

      <nav aria-label="Conversas" className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {conversations.length === 0 ? (
          <p className="px-2 py-1 text-sm text-sidebar-foreground/55">
            Suas conversas aparecem aqui.
          </p>
        ) : (
          <ul className="space-y-1">
            {conversations.map((conversation) => (
              <li
                key={conversation.id}
                className={cn(
                  "grid grid-cols-[minmax(0,1fr)_auto] items-center rounded-lg transition-colors",
                  conversation.id === activeId ? "bg-sidebar-accent" : "hover:bg-sidebar-accent/60",
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelect(conversation.id)}
                  aria-current={conversation.id === activeId ? "true" : undefined}
                  className="flex min-w-0 items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm focus-visible:ring-3 focus-visible:ring-sidebar-ring focus-visible:outline-hidden"
                >
                  <MessageSquare className="size-3.5 shrink-0 opacity-60" aria-hidden />
                  <span className="truncate">{conversation.title}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(conversation.id)}
                  aria-label={`Excluir conversa: ${conversation.title}`}
                  className="mr-1 rounded-md p-1.5 text-sidebar-foreground/45 transition-colors hover:text-sidebar-foreground focus-visible:ring-3 focus-visible:ring-sidebar-ring focus-visible:outline-hidden"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </nav>

      {connection}

      <p className="border-t border-sidebar-border px-5 py-4 text-xs leading-relaxed text-sidebar-foreground/55">
        As conversas ficam salvas apenas neste navegador.
      </p>
    </div>
  );
}
