import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Menu } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { BankConnectionPanel } from "@/components/chat/BankConnectionPanel";
import { ChatSidebar } from "@/components/chat/ChatSidebar";
import { Composer } from "@/components/chat/Composer";
import { MessageBubble, TypingBubble } from "@/components/chat/MessageBubble";
import { WelcomeScreen } from "@/components/chat/WelcomeScreen";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useConversations, type ChatMessage, type Conversation } from "@/hooks/use-conversations";
import { usePlaidLink } from "@/hooks/use-plaid-link";
import { usePluggyConnect } from "@/hooks/use-pluggy-connect";
import { answerFinanceQuestion } from "@/lib/answer-finance-question.functions";
import { getBankConnectionStatus, setActiveBankSource } from "@/lib/bank-source.functions";
import type { BankProviderName } from "@/lib/bank/types";

const TITLE = "POC Bank — Assistente financeiro de demonstração";
const DESCRIPTION =
  "Chat de finanças do POC Bank: pergunte sobre saldos, gastos e transações em um ambiente de demonstração com dados fictícios.";

const connectionQuery = queryOptions({
  queryKey: ["bank-connection"],
  queryFn: () => getBankConnectionStatus(),
});

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(connectionQuery),
  component: Index,
  errorComponent: IndexError,
  notFoundComponent: () => (
    <p className="p-8 text-center text-sm text-muted-foreground">Página não encontrada.</p>
  ),
});

function IndexError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  console.error(error);
  return (
    <div role="alert" className="grid h-dvh place-items-center bg-background p-8 text-center">
      <div>
        <p className="text-sm text-foreground">Não foi possível carregar o POC Bank.</p>
        <button
          type="button"
          onClick={() => {
            void router.invalidate();
            reset();
          }}
          className="mt-4 rounded-md border border-border bg-card px-3 py-1.5 text-sm font-medium hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden"
        >
          Tentar novamente
        </button>
      </div>
    </div>
  );
}

const NETWORK_ERROR =
  "Não foi possível falar com o servidor. Verifique sua conexão e tente novamente.";

function newMessage(
  role: ChatMessage["role"],
  text: string,
  extra: Partial<Pick<ChatMessage, "rows" | "source" | "isError">> = {},
): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role,
    text,
    rows: extra.rows ?? [],
    source: extra.source ?? null,
    isError: extra.isError ?? false,
  };
}

function Index() {
  const { conversations, setConversations } = useConversations();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const ask = useServerFn(answerFinanceQuestion);
  const mutation = useMutation({ mutationFn: (question: string) => ask({ data: { question } }) });

  const queryClient = useQueryClient();
  const { data: connection } = useSuspenseQuery(connectionQuery);

  const active = conversations.find((c) => c.id === activeId) ?? null;
  const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
  const busy = pendingId !== null;
  const messageCount = active?.messages.length ?? 0;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messageCount, busy, activeId]);

  const updateConversation = (id: string, change: (c: Conversation) => Conversation) => {
    setConversations((prev) => prev.map((c) => (c.id === id ? change(c) : c)));
  };

  const append = (id: string, message: ChatMessage) => {
    updateConversation(id, (c) => ({
      ...c,
      messages: [...c.messages, message],
      updatedAt: Date.now(),
    }));
  };

  const requestAnswer = async (conversationId: string, question: string) => {
    setPendingId(conversationId);
    try {
      const result = await mutation.mutateAsync(question);
      append(
        conversationId,
        result.ok
          ? newMessage("assistant", result.text, { rows: result.rows, source: result.source })
          : newMessage("assistant", result.error, { isError: true }),
      );
    } catch {
      append(conversationId, newMessage("assistant", NETWORK_ERROR, { isError: true }));
    } finally {
      setPendingId(null);
    }
  };

  const send = (raw: string) => {
    const question = raw.trim();
    if (!question || busy) return;
    const userMessage = newMessage("user", question);
    let conversationId = activeId;
    if (active && conversationId) {
      append(conversationId, userMessage);
    } else {
      conversationId = crypto.randomUUID();
      const created: Conversation = {
        id: conversationId,
        title: question.length > 48 ? `${question.slice(0, 48)}…` : question,
        messages: [userMessage],
        updatedAt: Date.now(),
      };
      setConversations((prev) => [created, ...prev]);
      setActiveId(conversationId);
    }
    void requestAnswer(conversationId, question);
  };

  const retry = () => {
    if (!active || busy) return;
    const lastQuestion = [...active.messages].reverse().find((m) => m.role === "user");
    if (!lastQuestion) return;
    updateConversation(active.id, (c) => ({
      ...c,
      messages: c.messages.filter((m) => !m.isError),
    }));
    void requestAnswer(active.id, lastQuestion.text);
  };

  // Connection results (success or failure) are reported in the chat itself.
  const report = (message: ChatMessage) => {
    if (active) {
      append(active.id, message);
      return;
    }
    const id = crypto.randomUUID();
    setConversations((prev) => [
      { id, title: "Conexão de conta de teste", messages: [message], updatedAt: Date.now() },
      ...prev,
    ]);
    setActiveId(id);
  };

  const refreshConnection = () => queryClient.invalidateQueries({ queryKey: ["bank-connection"] });

  const connectHandlers = (name: string) => ({
    onOpen: () => setMenuOpen(false),
    onConnected: (result: { text: string; rows: ChatMessage["rows"]; source: string }) => {
      void refreshConnection();
      report(newMessage("assistant", result.text, { rows: result.rows, source: result.source }));
    },
    onFailed: (error: string) => {
      void refreshConnection();
      report(newMessage("assistant", error, { isError: true }));
    },
    onDisconnected: () => {
      void refreshConnection();
      report(
        newMessage(
          "assistant",
          `Conta de teste ${name} desconectada. Enquanto ${name} for a fonte ativa, as respostas usam os dados de demonstração.`,
        ),
      );
    },
  });
  const pluggy = usePluggyConnect(connectHandlers("do Pluggy"));
  const plaid = usePlaidLink(connectHandlers("da Plaid"));

  const setSource = useServerFn(setActiveBankSource);
  const sourceMutation = useMutation({
    mutationFn: (source: BankProviderName) => setSource({ data: { source } }),
    onSuccess: (result) => {
      if (!result.ok) {
        report(
          newMessage("assistant", "Não consegui trocar a fonte dos dados agora. Tente novamente.", {
            isError: true,
          }),
        );
      }
    },
    onError: () => report(newMessage("assistant", NETWORK_ERROR, { isError: true })),
    onSettled: () => refreshConnection(),
  });

  const startNew = () => {
    setActiveId(null);
    setMenuOpen(false);
  };

  const select = (id: string) => {
    setActiveId(id);
    setMenuOpen(false);
  };

  const remove = (id: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (id === activeId) setActiveId(null);
  };

  const sidebar = (
    <ChatSidebar
      conversations={sorted}
      activeId={activeId}
      onNew={startNew}
      onSelect={select}
      onDelete={remove}
      connection={
        <BankConnectionPanel
          status={connection}
          controls={{ pluggy, plaid }}
          switching={sourceMutation.isPending}
          onSelectSource={(source) => {
            if (source !== connection.activeSource) sourceMutation.mutate(source);
          }}
        />
      }
    />
  );

  const lastMessage = active?.messages.at(-1);

  return (
    <div className="flex h-dvh bg-background text-foreground">
      <aside className="hidden w-72 shrink-0 md:block">{sidebar}</aside>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="w-72 gap-0 border-sidebar-border bg-sidebar p-0">
          <SheetTitle className="sr-only">Menu de conversas</SheetTitle>
          <SheetDescription className="sr-only">
            Inicie uma nova conversa ou abra uma conversa anterior.
          </SheetDescription>
          {sidebar}
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-3 py-2.5 sm:px-5">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Abrir menu de conversas"
            className="grid size-9 place-items-center rounded-lg transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden md:hidden"
          >
            <Menu className="size-5" aria-hidden />
          </button>
          <span className="hidden md:block" />
          <p className="truncate text-sm font-medium">{active ? active.title : "Nova conversa"}</p>
          <span className="rounded-full bg-warning px-2.5 py-1 text-[11px] font-semibold tracking-wide whitespace-nowrap text-warning-foreground">
            Ambiente de demonstração
          </span>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto">
          {active ? (
            <div
              role="log"
              aria-label="Mensagens da conversa"
              className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6"
            >
              {active.messages.map((message) => (
                <MessageBubble
                  key={message.id}
                  message={message}
                  {...(message.isError && message.id === lastMessage?.id && !busy
                    ? { onRetry: retry }
                    : {})}
                />
              ))}
              {pendingId === active.id ? <TypingBubble /> : null}
              <div ref={endRef} />
            </div>
          ) : (
            <WelcomeScreen disabled={busy} onPick={send} />
          )}
        </main>

        <div className="px-3 pb-3 sm:px-4 sm:pb-4">
          <div className="mx-auto w-full max-w-2xl">
            <Composer disabled={busy} onSend={send} />
            <p className="mt-2 text-center text-[11px] text-muted-foreground">
              Demonstração com dados fictícios. Não use para decisões financeiras reais.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
