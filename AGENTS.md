<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## POC Bank architecture

- All finance questions go through `answerFinanceQuestion` (`src/lib/answer-finance-question.functions.ts`); UI never reads bank data directly. Why: single entry point for the future AI call and providers.
- Bank data is read only through `BankDataProvider` adapters (`src/lib/bank/pluggy.server.ts`, `plaid.server.ts`), chosen by `getBankDataProvider` from the visitor's active source. Why: providers stay swappable.
- Pluggy REST calls live only in `src/lib/bank/pluggy-api.server.ts`; the browser gets nothing but the Connect Token from `src/lib/pluggy-connect.functions.ts`. Why: client secret and API key never leave the server.
- Raw provider payloads are mapped in `src/lib/bank/pluggy-normalize.ts` to the normalized model in `types.ts`; answer code and any future AI call see only that model. Why: no credentials, tokens or item ids reach the model. Keep `src/test/pluggy-normalize.test.ts` passing.
- The visitor's Pluggy itemId, Plaid access token and active source are kept in an encrypted httpOnly cookie (`connection-session.server.ts`, `SESSION_SECRET`); no server function returns them. `savePluggyItem` accepts sandbox connectors only and `plaid-api.server.ts` calls only the Plaid Sandbox host. Why: demo has no accounts or database and must not read real banks.
- Plaid REST calls live only in `src/lib/bank/plaid-api.server.ts`; the browser gets nothing but the link_token from `src/lib/plaid-link.functions.ts`, and payloads are mapped in `src/lib/bank/plaid-normalize.ts` (Plaid's positive amount = money out is flipped; loans and investments are left out). Why: same model as Pluggy, no token reaches the client or the model. Keep `src/test/plaid-normalize.test.ts` passing.
- Each answer reads exactly one source, the session's active source (`getBankDataProvider`), and amounts are formatted with the currency of the data (`formatMoney`). Why: Pluggy (BRL) and Plaid (USD) balances must never be mixed or relabelled.
- Transaction direction comes from the sign of the amount, not Pluggy's `type` flag. Why: the flag is inconsistent between bank accounts and cards.
- Provider and AI settings come from server env vars read in `src/lib/bank/config.server.ts` inside the handler, never `VITE_`-prefixed. Why: no secrets in the browser.
- Answers state only values read or summed from the provider snapshot (`src/lib/bank/finance-answer.ts`); unknown questions return the fallback. Why: no invented balances or transactions. Keep `src/test/finance-answer.test.ts` passing.
- Chat conversations are stored in browser localStorage (`src/hooks/use-conversations.ts`) by explicit request. Why: demo has no accounts.
