import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { readBankConfig } from "./bank/config.server";
import { readBankConnections } from "./bank/connection-session.server";
import { buildFinanceAnswer, type AnswerRow } from "./bank/finance-answer";
import { PlaidApiError } from "./bank/plaid-api.server";
import { PluggyApiError } from "./bank/pluggy-api.server";
import { getBankDataProvider, loadSnapshot } from "./bank/provider.server";

export type AnswerFinanceQuestionResult =
  | { ok: true; text: string; rows: AnswerRow[]; grounded: boolean; source: string }
  | { ok: false; error: string };

const inputSchema = z.object({ question: z.string().trim().min(1).max(500) });

// answer-finance-question: the single entry point between the chat and everything
// behind it. It reads the BankDataProvider of the visitor's active source (their Pluggy
// or Plaid Sandbox item when one is connected, demo data otherwise; never both at once)
// and answers with the deterministic engine. Later, the AI model call goes here too, receiving only the normalized
// snapshot as context: never credentials, tokens or item ids.
export const answerFinanceQuestion = createServerFn({ method: "POST" })
  .inputValidator((data) => inputSchema.parse(data))
  .handler(async ({ data }): Promise<AnswerFinanceQuestionResult> => {
    try {
      const config = readBankConfig();
      const { provider, label } = getBankDataProvider(config, await readBankConnections(config));
      const snapshot = await loadSnapshot(provider);
      const result = buildFinanceAnswer(data.question, snapshot);
      return {
        ok: true,
        text: result.text,
        rows: result.rows,
        grounded: result.grounded,
        source: label,
      };
    } catch (error) {
      console.error("answer-finance-question failed", error);
      return {
        ok: false,
        error:
          error instanceof PluggyApiError
            ? "Não consegui ler os dados da conta conectada no Pluggy. Tente novamente ou conecte a conta de novo."
            : error instanceof PlaidApiError
              ? "Não consegui ler os dados da conta conectada na Plaid. Tente novamente ou conecte a conta de novo."
              : "Não consegui consultar os dados agora. Tente novamente em instantes.",
      };
    }
  });
