import { useEffect, useState } from "react";
import { z } from "zod";

const STORAGE_KEY = "pocbank.conversations.v1";

const messageSchema = z.object({
  id: z.string(),
  role: z.enum(["user", "assistant"]),
  text: z.string(),
  rows: z.array(z.object({ label: z.string(), detail: z.string().nullable(), value: z.string() })),
  source: z.string().nullable(),
  isError: z.boolean(),
});

const conversationSchema = z.object({
  id: z.string(),
  title: z.string(),
  messages: z.array(messageSchema),
  updatedAt: z.number(),
});

export type ChatMessage = z.infer<typeof messageSchema>;
export type Conversation = z.infer<typeof conversationSchema>;

/** Conversation list kept only in this browser (localStorage). */
export function useConversations() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const parsed = z.array(conversationSchema).safeParse(raw ? JSON.parse(raw) : []);
      if (parsed.success) setConversations(parsed.data);
    } catch {
      // Unreadable storage: start with an empty list.
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
    } catch {
      // Storage full or blocked: the list simply won't survive a reload.
    }
  }, [conversations, loaded]);

  return { conversations, setConversations, loaded };
}
