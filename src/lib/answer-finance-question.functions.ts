import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { readBankConfig } from "./bank/config.server";
import { buildFinanceAnswer, type AnswerRow } from "./bank/finance-answer";
import { getBankDataProvider, loadSnapshot } from "./bank/provider.server";
import { PROVIDER_LABELS } from "./bank/types";

export type AnswerFinanceQuestionResult =
  | { ok: true; text: string; rows: AnswerRow[]; grounded: boolean; source: string }
  | { ok: false; error: string };

const inputSchema = z.object({ question: z.string().trim().min(1).max(500) });

// answer-finance-question: the single entry point between the chat and everything
// behind it. Today it reads the configured BankDataProvider (mock data) and answers
// with the deterministic engine. Later, the AI model call goes here too, receiving
// only the provider snapshot as context so answers stay grounded in that data.
export const answerFinanceQuestion = createServerFn({ method: "POST" })
  .inputValidator((data) => inputSchema.parse(data))
  .handler(async ({ data }): Promise<AnswerFinanceQuestionResult> => {
    try {
      const config = readBankConfig();
      const provider = getBankDataProvider(config);
      const snapshot = await loadSnapshot(provider);
      const result = buildFinanceAnswer(data.question, snapshot);
      const origin = provider.mode === "mock" ? "Dados de demonstração" : "Dados da conta";
      return {
        ok: true,
        text: result.text,
        rows: result.rows,
        grounded: result.grounded,
        source: `${origin} · adaptador ${PROVIDER_LABELS[provider.name]}`,
      };
    } catch (error) {
      console.error("answer-finance-question failed", error);
      return {
        ok: false,
        error: "Não consegui consultar os dados agora. Tente novamente em instantes.",
      };
    }
  });
