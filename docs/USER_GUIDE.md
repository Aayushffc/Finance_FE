# FinSight web app user guide

FinSight is organized around a left navigation. Pages are user-scoped and require a FinSight login. The names below match the current navigation and page tabs.

## Sign in and settings

Use the login page to sign in or create a local account, or use Google sign-in when configured. Settings lets you review profile preferences such as default currency/timezone and inspect system/AI health information. Changing a default does not convert existing balances or transaction amounts.

## Dashboard

**Dashboard** summarizes account balances, income and expenses over a selected trend window, spending categories, recent transactions, and available observations/recurring signals. It is calculated from the current ledger and recurring data. Empty history or an incomplete statement/email import can result in empty/zero totals. The dashboard does not read raw PDF text as a transaction total.

## AI Assistant

Use the assistant for ledger questions (for example spending comparisons, account balances, card utilization/due dates, upcoming recurring items) and document questions (fees and terms in indexed statements/notices). The assistant uses SQL tools for structured financial values and document search for text evidence; answers may show sources, citations, warnings, or a clarification request.

Each conversation retains its messages and assistant evidence. Use the conversation list to start/return to a chat and archive old chats. Follow-up questions such as “What about groceries?” work best in the same conversation. A new chat may ask for the missing date/category context.

You can ask the assistant to record a transaction. Give the amount, what it was for, date if relevant, payment/account hint, and currency if not your default. If the account cannot be identified safely, the assistant should ask you to specify one. Assistant-recorded transactions are distinguishable from manual form entries so later statement imports can reconcile them.

## Transactions

The Transactions page has three areas:

- **Ledger:** Search/filter transactions by account, date, category, flow, kind, and status; open a transaction to inspect/edit it; create a manual transaction; run supported batch categorization.
- **Merchants:** Review canonical merchant identities and aliases, resolve noisy names, and maintain useful mappings. A confirmed merchant/category correction helps future categorization.
- **Categories:** See the available categories and transaction counts, and use the classification preview to try candidate transaction details before applying changes. A preview is not a ledger write.

Debit/credit describes money direction; expense/income/refund/transfer/card payment describes meaning. A debit can be a purchase, card payment, or internal transfer, so select the kind that reflects the event.

## Accounts

Accounts has views for accounts, credit cards/cycles, and transfers/settlements. Create a bank/cash/wallet account first if you need one as a transaction destination. Cards store limit, network, last four digits, statement day, and due day; the full card number is not needed. Card balances represent debt and are reported separately from liquid account balances.

Use Transfers & Settlements to move value between your own accounts or record a card bill payment. Paired entries preserve balance movement without adding the movement itself to purchase spending. A reversal creates compensating entries.

## Statements

Statements supports three tabs:

1. **Upload CSV / PDF:** Select a bank or credit card statement. If the file is encrypted, enter its PDF password when prompted. The app reads the statement in a background job and shows a preview; this step does not yet import transaction rows.
2. **Gmail Statement PDFs:** Select a synced Gmail attachment and preview it without manually downloading/re-uploading. Enter a password if the attachment is protected.
3. **Imported Statements:** Review imported statement records and run balance/line reconciliation.

In the preview, verify the destination account, statement period, balances/totals, due date/minimum due when applicable, and each included transaction. **Approve N & Import** both confirms the selected N rows and queues the import. The worker creates statement-backed transactions, merges supported matches, updates the account balance from an eligible closing balance, and may index statement wording for assistant search. When period dates are available, assistant-entered transactions absent from that statement are removed for the same account/period; manual form entries are not included in this cleanup.

The app remembers an in-progress statement draft/job per signed-in user so you can navigate away and return. The uploaded file content can be stored locally in browser IndexedDB while a draft is active; cancel/reset clears that draft. Only select trusted files and sign out/clear browser data on a shared device.

If a job stays in progress, the server-side worker may not be running. If import completes, data refreshes automatically and the UI opens Imported Statements.

See the [full statement import guide](../../Financial/docs/STATEMENT_IMPORT_GUIDE.md) for preview checks, matching, result counts, and troubleshooting.

## Connections and review queue

### Connections

Connect Gmail through Google OAuth with read-only scope. The page can verify the account, queue a historical backfill, show sync state/jobs, and configure a query/lookback. A completed sync means emails were fetched; classification/extraction is a later stage and not every email becomes a transaction. Disconnecting revokes/scrubs credentials when the provider allows it.

### Review Queue

The Review Queue shows extracted email candidates and uncertain reconciliation matches. Review amount/date, merchant, category, account, and duplicate hints before promoting a candidate into the ledger. Ignore messages that are irrelevant. Confirm/reject uncertain matches deliberately; confirming links evidence, while rejecting keeps separate records.

## Recurring payments

Recurring lets you create a subscription/rent/EMI/salary/utility rule, detect cadence patterns from imported ledger history, view projected upcoming events, and edit or remove rules. Forecasts depend on having enough dated transaction history and accurate next due dates. A rule is a projection, not a scheduled bank debit.

## Documents

Documents accepts a PDF, pasted text, or supported synced email/attachment. It stores cleaned searchable text/chunks and optional embeddings, not the original upload as a local server file. Use keyword search when embeddings are unavailable; semantic/hybrid search needs Gemini embedding configuration. Query results show document/source/page/section citations when available.

Use Documents for wording such as annual fees, late charges, terms, or notice details. Use Transactions/Accounts for exact ledger totals and current balances.

## Common troubleshooting

| Symptom | Check |
|---|---|
| Dashboard shows zero | Confirm transactions were imported for the signed-in account and selected date window; check account/currency/kind filters. |
| Statement is still reading/importing | Confirm backend worker is running, then inspect the job error/status if it failed. |
| Password prompt remains | Re-enter the PDF password and wait for the new preview job; verify the password and that the PDF is actually encrypted. |
| Document search finds nothing | Confirm a document was indexed, check indexing status, choose keyword/semantic/hybrid appropriately, and verify the document belongs to this user. |
| Assistant uses no tool | Inspect the answer's intent/trace when available; make the question specific and confirm the underlying ledger/document data exists. |
| Changes appear stale | Wait for job completion; the app invalidates relevant React Query caches on completion. Reopen the view if a page was already unmounted during a job. |

For service-level diagnosis see [backend features](../../Financial/docs/FEATURES_AND_WORKFLOWS.md) and [development](../../Financial/docs/DEVELOPMENT.md).
