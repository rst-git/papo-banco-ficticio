import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { readBankConfig } from "./bank/config.server";
import { readPluggyConnection } from "./bank/connection-session.server";
import { buildFinanceAnswer, type AnswerRow } from "./bank/finance-answer";
import { PluggyApiError } from "./bank/pluggy-api.server";
import { getBankDataProvider, loadSnapshot } from "./bank/provider.server";
import { PROVIDER_LABELS } from "./bank/types";

export type AnswerFinanceQuestionResult =
  | { ok: true; text: string; rows: AnswerRow[]; grounded: boolean; source: string }
  | { ok: false; error: string };

const inputSchema = z.object({ question: z.string().trim().min(1).max(500) });

// answer-finance-question: the single entry point between the chat and everything
// behind it. It reads the configured BankDataProvider (the visitor's Pluggy Sandbox
// item when one is connected, demo data otherwise) and answers with the deterministic
// engine. Later, the AI model call goes here too, receiving only the normalized
// snapshot as context: never credentials, tokens or item ids.
export const answerFinanceQuestion = createServerFn({ method: "POST" })
  .inputValidator((data) => inputSchema.parse(data))
  .handler(async ({ data }): Promise<AnswerFinanceQuestionResult> => {
    try {
      const config = readBankConfig();
      const connection =
        config.provider === "pluggy" && config.sessionSecret
          ? await readPluggyConnection(config)
          : null;
      const provider = getBankDataProvider(config, connection);
      const snapshot = await loadSnapshot(provider);
      const result = buildFinanceAnswer(data.question, snapshot);
      return {
        ok: true,
        text: result.text,
        rows: result.rows,
        grounded: result.grounded,
        source: connection
          ? `Pluggy Sandbox · ${connection.institution}`
          : `Dados de demonstração · adaptador ${PROVIDER_LABELS[provider.name]}`,
      };
    } catch (error) {
      console.error("answer-finance-question failed", error);
      return {
        ok: false,
        error:
          error instanceof PluggyApiError
            ? "Não consegui ler os dados da conta conectada no Pluggy. Tente novamente ou conecte a conta de novo."
            : "Não consegui consultar os dados agora. Tente novamente em instantes.",
      };
    }
  });
