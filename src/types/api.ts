export * from "./integration";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  default_currency: string;
  timezone: string;
  is_active: boolean;
  has_password: boolean;
  created_at: string;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: string;
  expires_in_seconds: number;
  user: UserProfile;
  connection_id?: string | null;
}

export interface UserProfileUpdateRequest {
  full_name?: string | null;
  default_currency?: string;
  timezone?: string;
}

export type IngestionJobStatus =
  | "pending"
  | "running"
  | "completed"
  | "partial_success"
  | "failed";

export interface IngestionJob {
  id: string;
  connection_id: string | null;
  email_sync_id: string | null;
  job_type: string;
  status: IngestionJobStatus;
  search_query: string | null;
  cursor_before: string | null;
  cursor_after: string | null;
  page_token_checkpoint: string | null;
  use_default_query: boolean;
  auto_process: boolean;
  use_llm_fallback: boolean;
  messages_discovered: number;
  messages_processed: number;
  messages_skipped: number;
  messages_failed: number;
  retry_count: number;
  max_retries: number;
  next_retry_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  error_code: string | null;
  error_message: string | null;
  error_details: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface GmailBackfillRequest {
  connection_id: string;
  query?: string | null;
  lookback_days?: number;
  use_default_query?: boolean;
  auto_process?: boolean;
  use_llm_fallback?: boolean;
}

export interface IngestionJobListResponse {
  items: IngestionJob[];
  total: number;
  limit: number;
  offset: number;
}

export interface EmailSyncStateResponse {
  id: string;
  connection_id: string;
  last_history_id: string | null;
  sync_query: string | null;
  initial_sync_lookback_days: number;
  initial_sync_completed_at: string | null;
  last_synced_at: string | null;
  latest_job_id: string | null;
  latest_job_status: IngestionJobStatus | null;
  latest_checkpoint_page_token: string | null;
  created_at: string;
  updated_at: string;
}

export interface GmailSyncRequest {
  connection_id: string;
  query?: string | null;
  lookback_days?: number | null;
  use_default_query?: boolean;
  max_messages?: number;
  full_sync?: boolean;
  auto_process?: boolean;
  use_llm_fallback?: boolean;
}

export interface RawFinancialRecordSummary {
  id: string;
  source_message_id: string;
  sender: string | null;
  subject: string | null;
  classification: string | null;
  processing_status: string;
  occurred_at: string | null;
  created_at: string;
}

export interface GmailSyncSummaryResponse {
  job_id: string;
  job_status: IngestionJobStatus;
  job_type: string;
  connection_id: string;
  sync_mode: string;
  search_query: string | null;
  fetched_count: number;
  skipped_existing_count: number;
  classified_count: number;
  extracted_count: number;
  ignored_count: number;
  failed_count: number;
  sync_cursor: string | null;
  records: RawFinancialRecordSummary[];
}

export interface AccountBalanceSummary {
  liquid_assets_by_type: Record<string, string>;
  total_liquid_assets: string;
  credit_card_outstanding: string;
  total_credit_limit: string;
  total_available_credit: string;
  net_position: string;
  active_account_count: number;
}

export interface MonthlyCashflowPoint {
  month_key: string;
  month_label: string;
  currency: string;
  income: string;
  expenses: string;
  refunds: string;
  net_cashflow: string;
}

export interface CategorySpendItem {
  currency: string;
  category: string;
  total_amount: string;
  share_percent: string;
  transaction_count: number;
}

export interface TopMerchantItem {
  currency: string;
  merchant_name: string;
  total_amount: string;
  transaction_count: number;
}

export interface AccountDistributionItem {
  id: string;
  name: string;
  account_type: "bank" | "cash" | "wallet" | "credit_card";
  institution: string | null;
  currency: string;
  current_balance: string;
}

export interface UpcomingPaymentItem {
  scheduled_spend_id: string;
  name: string;
  pattern_kind: string;
  direction: "debit" | "credit";
  category: string;
  expected_amount: string;
  currency: string;
  expected_date: string;
  frequency: string;
  auto_pay: boolean;
  confidence: string;
}

export interface TransactionItem {
  id: string;
  account_id: string;
  direction: "debit" | "credit";
  kind: "expense" | "income" | "transfer" | "card_payment" | "refund";
  amount: string;
  currency: string;
  occurred_at: string;
  merchant_id: string | null;
  merchant_name: string | null;
  description: string;
  category: string | null;
  subcategory: string | null;
  payment_method: string;
  status: string;
  notes: string | null;
}

export interface DashboardSyncStatusItem {
  connection_id: string;
  provider: string;
  account_email: string | null;
  connection_status: string;
  last_synced_at: string | null;
  latest_job_status: string | null;
  latest_job_fetched: number | null;
}

export interface DashboardDocumentSummary {
  id: string;
  title: string;
  document_type: string;
  document_date: string | null;
  indexing_status: string;
  chunk_count: number;
}

export interface DashboardObservation {
  id: string;
  severity: "info" | "positive" | "warning";
  title: string;
  detail: string;
  source: string;
}

export interface DashboardOverviewResponse {
  as_of: string;
  primary_currency: string;
  balance_summary: AccountBalanceSummary;
  monthly_income: string;
  monthly_expenses: string;
  monthly_refunds: string;
  net_cashflow: string;
  previous_month_expenses: string;
  expense_change_percent: string | null;
  monthly_cashflow_series: MonthlyCashflowPoint[];
  spending_by_category: CategorySpendItem[];
  top_merchants: TopMerchantItem[];
  balance_distribution: AccountDistributionItem[];
  upcoming_payments: UpcomingPaymentItem[];
  recent_transactions: TransactionItem[];
  recent_documents: DashboardDocumentSummary[];
  sync_status: DashboardSyncStatusItem[];
  observations: DashboardObservation[];
}

export interface AIObservabilityMetrics {
  total_agent_runs: number;
  total_tool_calls: number;
  tool_failures: number;
  prompt_injections_blocked: number;
  rate_limits_triggered: number;
  clarifications_requested: number;
  timeouts_or_errors: number;
  mean_latency_ms: number;
  total_input_tokens?: number;
  total_output_tokens?: number;
  total_tokens?: number;
  intent_counts: Record<string, number>;
  tool_counts: Record<string, number>;
  last_updated_at: string | null;
}


// =============================================================================
// Batch 4: Transactions, Normalization, Merchants, Categorization & Review Queue
// =============================================================================

export type AccountType = "bank" | "cash" | "wallet" | "credit_card";
export type CardNetwork = "visa" | "mastercard" | "rupay" | "amex" | "diners" | "other";
export type TransactionDirection = "debit" | "credit";
export type TransactionKind = "expense" | "income" | "transfer" | "card_payment" | "refund";
export type PaymentMethod =
  | "cash"
  | "upi"
  | "credit_card"
  | "debit_card"
  | "net_banking"
  | "auto_debit"
  | "bank_transfer";
export type TransactionStatus = "pending" | "posted" | "reconciled";
export type MealContext = "breakfast" | "lunch" | "snack" | "dinner" | "late_night";

export interface TransactionSourceItem {
  id: string;
  transaction_id: string;
  raw_financial_record_id: string | null;
  statement_id: string | null;
  source_type: string;
  external_ref: string;
  is_primary: boolean;
  raw_text: string | null;
  extracted_amount: string | null;
  extracted_currency: string | null;
  extracted_at: string | null;
  extracted_payment_method: string | null;
  extracted_account_hint: string | null;
  reference_number: string | null;
  confidence: string | null;
  created_at: string;
  updated_at: string;
}

export interface TransactionAccountSummary {
  id: string;
  name: string;
  account_type: AccountType;
  currency: string;
}

export interface TransactionDetailResponse {
  id: string;
  account_id: string;
  direction: TransactionDirection;
  kind: TransactionKind;
  amount: string;
  currency: string;
  occurred_at: string;
  merchant_id: string | null;
  merchant_name: string | null;
  description: string;
  category: string | null;
  subcategory: string | null;
  meal_context: MealContext | null;
  payment_method: PaymentMethod;
  status: TransactionStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  account: TransactionAccountSummary | null;
  sources: TransactionSourceItem[];
}

export interface TransactionListResponse {
  items: TransactionDetailResponse[];
  total: number;
  limit: number;
  offset: number;
}

export interface TransactionCreateRequest {
  account_id: string;
  direction: TransactionDirection;
  kind: TransactionKind;
  amount: string | number;
  currency?: string;
  occurred_at: string;
  merchant_name?: string | null;
  description?: string;
  category?: string | null;
  subcategory?: string | null;
  meal_context?: MealContext | null;
  payment_method: PaymentMethod;
  status?: TransactionStatus;
  notes?: string | null;
  adjust_account_balance?: boolean | null;
}

export interface TransactionUpdateRequest {
  account_id?: string;
  direction?: TransactionDirection;
  kind?: TransactionKind;
  amount?: string | number;
  currency?: string;
  occurred_at?: string;
  merchant_name?: string | null;
  description?: string;
  category?: string | null;
  subcategory?: string | null;
  meal_context?: MealContext | null;
  payment_method?: PaymentMethod;
  status?: TransactionStatus;
  notes?: string | null;
  adjust_account_balance?: boolean | null;
}

export interface TransactionCreateResponse {
  transaction: TransactionDetailResponse;
  created: boolean;
  potential_duplicate_ids: string[];
}

export interface TransactionNormalizeRequest {
  description?: string | null;
  merchant_name?: string | null;
  amount?: string | number | null;
  currency?: string | null;
  occurred_at?: string | null;
  direction?: string | null;
  kind?: string | null;
  payment_method?: string | null;
  reference_number?: string | null;
}

export interface NormalizedTransactionResult {
  original_description: string;
  normalized_description: string;
  raw_merchant_name: string | null;
  cleaned_merchant_name: string | null;
  amount: string | null;
  currency: string;
  occurred_at: string | null;
  direction: TransactionDirection | null;
  kind: TransactionKind | null;
  payment_method: PaymentMethod | null;
  reference_number: string | null;
  account_hint: string | null;
  normalization_notes: string[];
}

export interface CategoryDefinition {
  name: string;
  description: string;
  subcategories: string[];
  transaction_count: number;
}

export interface CategoryTaxonomyResponse {
  categories: CategoryDefinition[];
  uncategorized_transaction_count: number;
}

export interface TransactionCategorizeRequest {
  merchant_name?: string | null;
  description?: string;
  amount?: string | number | null;
  direction?: TransactionDirection | null;
  kind?: TransactionKind | null;
  payment_method?: PaymentMethod | null;
  occurred_at?: string | null;
  use_llm_fallback?: boolean;
}

export interface TransactionCategorizationResult {
  category: string;
  subcategory: string | null;
  meal_context: MealContext | null;
  confidence: string;
  provenance: string;
  matched_rule: string | null;
  merchant_id: string | null;
  canonical_merchant_name: string | null;
  llm_used: boolean;
}

export interface TransactionCategorizeApplyResponse {
  transaction: TransactionDetailResponse;
  categorization: TransactionCategorizationResult;
}

export interface TransactionBatchCategorizeResponse {
  scanned: number;
  updated: number;
  skipped: number;
  uncategorized: number;
  items: TransactionCategorizeApplyResponse[];
}

export interface CategoryOverrideRequest {
  category: string;
  subcategory?: string | null;
  learn_for_merchant?: boolean;
}

export interface MerchantAliasItem {
  id: string;
  merchant_id: string;
  raw_pattern: string;
  normalized_alias: string;
  source_type: string | null;
  confidence: string;
  match_count: number;
  created_at: string;
  updated_at: string;
}

export interface MerchantItem {
  id: string;
  canonical_name: string;
  normalized_key: string;
  default_category: string | null;
  default_subcategory: string | null;
  category_confidence: string;
  is_user_confirmed: boolean;
  transaction_count: number;
  created_at: string;
  updated_at: string;
  aliases: MerchantAliasItem[];
}

export interface MerchantListResponse {
  items: MerchantItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface MerchantCreateRequest {
  canonical_name: string;
  default_category?: string | null;
  default_subcategory?: string | null;
  is_user_confirmed?: boolean;
  aliases?: string[];
}

export interface MerchantUpdateRequest {
  canonical_name?: string;
  default_category?: string | null;
  default_subcategory?: string | null;
  is_user_confirmed?: boolean;
}

export interface MerchantResolutionResponse {
  merchant: MerchantItem | null;
  merchant_id: string | null;
  canonical_name: string | null;
  raw_input: string | null;
  cleaned_name: string | null;
  normalized_key: string | null;
  suggested_category: string | null;
  suggested_subcategory: string | null;
  confidence: string;
  match_source: string;
  alias_created: boolean;
}

export type MatchStatus = "suggested" | "confirmed" | "rejected" | "auto_confirmed";

export interface TransactionMatchItem {
  id: string;
  transaction_id: string;
  matched_transaction_id: string | null;
  raw_financial_record_id: string | null;
  statement_id: string | null;
  transaction_source_id: string | null;
  source_type: string | null;
  external_ref: string | null;
  status: MatchStatus;
  confidence: string;
  match_rule: string;
  evidence: Record<string, unknown>;
  reason: string | null;
  decided_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MatchTransactionSnapshot {
  id: string;
  account_id: string;
  direction: TransactionDirection;
  kind: TransactionKind;
  amount: string;
  currency: string;
  occurred_at: string;
  merchant_name: string | null;
  description: string;
  payment_method: PaymentMethod;
  status: TransactionStatus;
}

export interface ReviewQueueItem {
  match: TransactionMatchItem;
  transaction: MatchTransactionSnapshot | null;
  matched_transaction: MatchTransactionSnapshot | null;
}

export interface MatchReviewQueueResponse {
  items: ReviewQueueItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface TransactionMatchListResponse {
  items: TransactionMatchItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface DuplicateScanResponse {
  scanned_transactions: number;
  auto_confirmed: number;
  suggested: number;
  matches: TransactionMatchItem[];
}

export interface RefundMatchScanResponse {
  scanned_refunds: number;
  auto_confirmed: number;
  suggested: number;
  unmatched: number;
  matches: TransactionMatchItem[];
}

export interface PendingToSettledScanResponse {
  scanned_pending: number;
  auto_confirmed: number;
  suggested: number;
  matches: TransactionMatchItem[];
}

export interface EmailAttachmentItem {
  id: string;
  raw_financial_record_id: string;
  gmail_attachment_id: string | null;
  filename: string;
  mime_type: string;
  file_size: number;
  content_hash: string | null;
  storage_location: string | null;
  is_password_protected: boolean;
  password_hint: string | null;
  processing_status: string;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface RawFinancialRecordDetail {
  id: string;
  connection_id: string | null;
  ingestion_job_id: string | null;
  source_type: string;
  source_record_id: string;
  gmail_message_id: string | null;
  gmail_thread_id: string | null;
  history_id: string | null;
  sender: string;
  sender_email: string | null;
  subject: string;
  received_at: string;
  snippet: string | null;
  raw_content: string | null;
  content_hash: string;
  is_redacted: boolean;
  retained_until: string | null;
  classification: string;
  classification_confidence: string | null;
  classification_reason: string | null;
  processing_status: string;
  extracted_payload: Record<string, unknown> | null;
  retry_count: number;
  error_message: string | null;
  attachments: EmailAttachmentItem[];
  created_at: string;
  updated_at: string;
}

export interface RawRecordListResponse {
  items: RawFinancialRecordDetail[];
  total: number;
  limit: number;
  offset: number;
}

export interface RecordStageRunResponse {
  processed_count: number;
  items: RawFinancialRecordDetail[];
}

export interface AttachmentInspectionResponse {
  filename: string;
  mime_type: string;
  declared_size: number;
  byte_length: number;
  content_hash: string;
  detected_format: string;
  parser_readable: boolean;
  is_password_protected: boolean;
  password_hint: string | null;
  summary_details: Record<string, unknown>;
}

// =============================================================================
// Batch 5: Accounts, Credit Cards, Transfers, Statements & Recurring Cashflow
// =============================================================================

export interface CreditCardBrief {
  id: string;
  card_network: CardNetwork;
  last_four_digits: string;
  credit_limit: string;
  statement_day: number;
  payment_due_day: number;
  grace_period_days: number | null;
  is_active: boolean;
}

export interface FinancialAccountItem {
  id: string;
  name: string;
  account_type: AccountType;
  institution: string | null;
  masked_number: string | null;
  currency: string;
  current_balance: string;
  balance_as_of: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  credit_card: CreditCardBrief | null;
}

export interface FinancialAccountListResponse {
  items: FinancialAccountItem[];
  total: number;
}

export interface FinancialAccountCreateRequest {
  name: string;
  account_type: AccountType;
  institution?: string | null;
  masked_number?: string | null;
  currency?: string;
  current_balance?: string | number;
  is_active?: boolean;
}

export interface FinancialAccountUpdateRequest {
  name?: string;
  institution?: string | null;
  masked_number?: string | null;
  currency?: string;
  current_balance?: string | number;
  is_active?: boolean;
}

export interface CreditCardAccountInfo {
  id: string;
  name: string;
  institution: string | null;
  currency: string;
  current_balance: string;
  balance_as_of: string | null;
  is_active: boolean;
}

export interface CreditCardItem {
  id: string;
  account_id: string;
  card_network: CardNetwork;
  last_four_digits: string;
  credit_limit: string;
  statement_day: number;
  payment_due_day: number;
  grace_period_days: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  account: CreditCardAccountInfo | null;
}

export interface CreditCardListResponse {
  items: CreditCardItem[];
  total: number;
}

export interface CreditCardCreateRequest {
  account_id?: string | null;
  account_name?: string | null;
  institution?: string | null;
  currency?: string;
  current_balance?: string | number;
  card_network: CardNetwork;
  last_four_digits: string;
  credit_limit: string | number;
  statement_day: number;
  payment_due_day: number;
  grace_period_days?: number | null;
}

export interface CreditCardUpdateRequest {
  card_network?: CardNetwork;
  last_four_digits?: string;
  credit_limit?: string | number;
  statement_day?: number;
  payment_due_day?: number;
  grace_period_days?: number | null;
  is_active?: boolean;
}

export interface CreditCardCycleSummaryResponse {
  credit_card: CreditCardItem;
  as_of: string;
  cycle_start: string;
  cycle_end: string;
  next_statement_date: string;
  next_due_date: string;
  cycle_debits: string;
  cycle_credits: string;
  net_cycle_spend: string;
  current_outstanding: string;
  available_credit: string;
  utilization_percent: string;
}

export type TransferType =
  | "self_transfer"
  | "card_bill_payment"
  | "cash_withdrawal"
  | "cash_deposit";
export type TransferStatus = "completed" | "reversed";

export interface TransferItem {
  id: string;
  from_account_id: string;
  to_account_id: string;
  outgoing_transaction_id: string;
  incoming_transaction_id: string;
  transfer_type: TransferType;
  status: TransferStatus;
  amount: string;
  currency: string;
  occurred_at: string;
  notes: string | null;
  reversed_at: string | null;
  reversal_outgoing_transaction_id: string | null;
  reversal_incoming_transaction_id: string | null;
  created_at: string;
  updated_at: string;
  from_account: TransactionAccountSummary | null;
  to_account: TransactionAccountSummary | null;
}

export interface TransferListResponse {
  items: TransferItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface TransferCreateRequest {
  from_account_id: string;
  to_account_id: string;
  transfer_type?: TransferType | null;
  amount: string | number;
  currency?: string;
  occurred_at: string;
  notes?: string | null;
}

export type StatementType = "bank" | "credit_card";
export type StatementProcessingStatus =
  | "uploaded"
  | "processing"
  | "completed"
  | "partial_success"
  | "failed";

export interface StatementAccountSummary {
  id: string;
  name: string;
  account_type: AccountType;
  currency: string;
}

export interface StatementItem {
  id: string;
  account_id: string;
  statement_type: StatementType;
  file_name: string;
  file_hash: string;
  storage_location: string | null;
  statement_period_start: string | null;
  statement_period_end: string | null;
  opening_balance: string | null;
  closing_balance: string | null;
  total_debits: string | null;
  total_credits: string | null;
  due_date: string | null;
  minimum_due: string | null;
  processing_status: StatementProcessingStatus;
  ingestion_job_id: string | null;
  created_at: string;
  updated_at: string;
  account: StatementAccountSummary | null;
}

export interface StatementListResponse {
  items: StatementItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface StatementUploadRequest {
  account_id: string;
  statement_type: StatementType;
  file_name: string;
  content_base64: string;
  statement_period_start?: string | null;
  statement_period_end?: string | null;
  opening_balance?: string | number | null;
  closing_balance?: string | number | null;
}

export interface StatementCreateResponse {
  statement: StatementItem;
  duplicate_detected: boolean;
}

export interface StatementReconciliationResponse {
  statement_id: string;
  statement_type: StatementType;
  opening_balance: string | null;
  closing_balance: string | null;
  statement_debits: string | null;
  statement_credits: string | null;
  expected_closing_from_statement_totals: string | null;
  statement_internal_discrepancy: string | null;
  ledger_debits: string;
  ledger_credits: string;
  ledger_transaction_count: number;
  ledger_computed_closing: string | null;
  ledger_vs_closing_discrepancy: string | null;
  is_balanced: boolean;
  source_scope: string;
}

export interface StatementLineInput {
  external_ref: string;
  amount: string | number;
  currency?: string;
  direction: TransactionDirection;
  occurred_at: string;
  merchant_name?: string | null;
  description?: string;
  reference_number?: string | null;
  payment_method?: PaymentMethod | null;
}

export interface StatementLineOutcome {
  external_ref: string;
  outcome: string;
  canonical_transaction_id: string | null;
  match_id: string | null;
}

export interface StatementReconcileLinesResponse {
  statement_id: string;
  total_lines: number;
  matched_auto: number;
  suggested: number;
  created_transactions: number;
  unmatched: number;
  line_outcomes: StatementLineOutcome[];
  balance_reconciliation: StatementReconciliationResponse;
}

export interface StatementDetectedAccount {
  matched_account_id: string | null;
  matched_account_name: string | null;
  action: "use_existing" | "create_new" | string;
  suggested_name: string;
  account_type: AccountType;
  institution: string | null;
  masked_number: string | null;
  last_four_digits: string | null;
  currency: string;
  credit_limit: string | null;
  current_balance: string | null;
}

export interface StatementValidationSummary {
  status: "balanced" | "discrepancy" | "unverified" | string;
  opening_balance: string | null;
  closing_balance: string | null;
  computed_closing_balance: string | null;
  discrepancy: string | null;
  total_debits: string;
  total_credits: string;
  line_count: number;
  running_balance_mismatches: number;
  already_imported_lines: number;
  matched_gmail_lines: number;
  new_lines: number;
  warnings: string[];
}

export interface StatementPreviewLine {
  row_index: number;
  occurred_at: string;
  description: string;
  cleaned_description: string;
  merchant_name: string | null;
  amount: string;
  currency: string;
  direction: TransactionDirection;
  kind: TransactionKind;
  payment_method: PaymentMethod;
  category: string | null;
  subcategory: string | null;
  reference_number: string | null;
  balance: string | null;
  external_ref: string;
  reconcile_status: "new" | "matched_email" | "already_imported" | string;
  matched_transaction_id: string | null;
  matched_transaction_merchant: string | null;
  matched_transaction_description: string | null;
  include: boolean;
}

export interface StatementImportPreviewRequest {
  file_name: string;
  content_base64: string;
  account_id?: string | null;
  password?: string | null;
  use_llm?: boolean;
}

export interface StatementImportPreviewResponse {
  status: "ready" | "password_required" | "duplicate_file" | string;
  is_password_protected: boolean;
  invalid_password: boolean;
  error_message: string | null;
  file_name: string;
  file_format: string;
  file_hash: string;
  parsed_by: string;
  page_count: number | null;
  duplicate_statement_id: string | null;
  email_attachment_id: string | null;
  statement_type: StatementType;
  statement_period_start: string | null;
  statement_period_end: string | null;
  due_date: string | null;
  minimum_due: string | null;
  detected_account: StatementDetectedAccount | null;
  validation: StatementValidationSummary | null;
  lines: StatementPreviewLine[];
}

export interface StatementImportCommitLine {
  row_index: number;
  occurred_at: string;
  description: string;
  cleaned_description?: string | null;
  merchant_name?: string | null;
  amount: string | number;
  currency?: string;
  direction: TransactionDirection;
  kind: TransactionKind;
  payment_method: PaymentMethod;
  category?: string | null;
  subcategory?: string | null;
  reference_number?: string | null;
  external_ref: string;
  matched_transaction_id?: string | null;
  include: boolean;
}

export interface StatementImportCommitRequest {
  file_name: string;
  content_base64?: string | null;
  file_hash?: string | null;
  email_attachment_id?: string | null;
  account_id?: string | null;
  create_account?: boolean;
  account_name?: string | null;
  account_type?: AccountType;
  institution?: string | null;
  masked_number?: string | null;
  last_four_digits?: string | null;
  currency?: string;
  credit_limit?: string | number | null;
  statement_type?: StatementType;
  statement_period_start?: string | null;
  statement_period_end?: string | null;
  opening_balance?: string | number | null;
  closing_balance?: string | number | null;
  total_debits?: string | number | null;
  total_credits?: string | number | null;
  due_date?: string | null;
  minimum_due?: string | number | null;
  update_account_balance?: boolean;
  index_rag?: boolean;
  password?: string | null;
  lines: StatementImportCommitLine[];
}

export interface StatementImportCommitResponse {
  statement: StatementItem;
  account_id: string;
  account_created: boolean;
  account_updated: boolean;
  created_transactions: number;
  matched_email_transactions: number;
  skipped_already_imported: number;
  removed_assistant_transactions: number;
  rag_document_id: string | null;
  embedded_chunks: number;
}

export interface StatementImportJobQueuedResponse {
  job_id: string;
  status: string;
  action: string;
  created_at: string;
}

export interface StatementImportJobStatusResponse {
  job_id: string;
  status: "pending" | "running" | "completed" | "partial_success" | "failed" | string;
  action: string | null;
  messages_discovered: number;
  messages_processed: number;
  messages_skipped: number;
  error_code: string | null;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  preview_result: StatementImportPreviewResponse | null;
  commit_result: StatementImportCommitResponse | null;
}

export type RecurrenceFrequency = "one_time" | "weekly" | "monthly" | "quarterly" | "yearly";
export type RecurringPatternKind = "subscription" | "rent" | "salary" | "emi" | "utility" | "other";

export interface ScheduledSpendItem {
  id: string;
  account_id: string | null;
  merchant_id: string | null;
  name: string;
  pattern_key: string;
  pattern_kind: RecurringPatternKind;
  direction: TransactionDirection;
  category: string;
  expected_amount: string;
  amount_tolerance_pct: string;
  currency: string;
  frequency: RecurrenceFrequency;
  last_occurred_on: string | null;
  next_due_date: string;
  occurrence_count: number;
  confidence: string;
  auto_pay: boolean;
  is_detected: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ScheduledSpendListResponse {
  items: ScheduledSpendItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface ScheduledSpendCreateRequest {
  name: string;
  account_id?: string | null;
  pattern_kind: RecurringPatternKind;
  direction: TransactionDirection;
  category: string;
  expected_amount: string | number;
  currency?: string;
  frequency: RecurrenceFrequency;
  next_due_date: string;
  auto_pay?: boolean;
  is_active?: boolean;
}

export interface ScheduledSpendUpdateRequest {
  name?: string;
  expected_amount?: string | number;
  frequency?: RecurrenceFrequency;
  next_due_date?: string;
  auto_pay?: boolean;
  is_active?: boolean;
}

export interface DetectedRecurringPattern {
  name: string;
  pattern_key: string;
  pattern_kind: RecurringPatternKind;
  direction: TransactionDirection;
  category: string;
  expected_amount: string;
  currency: string;
  frequency: RecurrenceFrequency;
  occurrence_count: number;
  last_occurred_on: string;
  next_due_date: string;
  confidence: string;
  auto_pay: boolean;
  merchant_id: string | null;
  account_id: string | null;
  scheduled_spend_id: string | null;
}

export interface RecurringDetectionResponse {
  scanned_transactions: number;
  patterns_detected: number;
  created_rules: number;
  updated_rules: number;
  patterns: DetectedRecurringPattern[];
}

export interface ExpectedRecurringTransaction {
  scheduled_spend_id: string;
  name: string;
  pattern_kind: RecurringPatternKind;
  direction: TransactionDirection;
  category: string;
  expected_amount: string;
  currency: string;
  expected_date: string;
  frequency: RecurrenceFrequency;
  auto_pay: boolean;
  confidence: string;
}

export interface RecurringForecastResponse {
  as_of: string;
  horizon_end: string;
  total_expected_inflows: string;
  total_expected_outflows: string;
  net_projected_cashflow: string;
  items: ExpectedRecurringTransaction[];
}


// =============================================================================
// Batch 6: Financial Document Intelligence & Hybrid RAG
// =============================================================================

export type FinancialDocumentType =
  | "bank_statement"
  | "credit_card_statement"
  | "invoice"
  | "receipt"
  | "financial_email"
  | "subscription_notice"
  | "bank_notice"
  | "fee_explanation"
  | "tax_document"
  | "other";

export type DocumentSourceOrigin =
  | "gmail_email"
  | "statement_pdf"
  | "uploaded_pdf"
  | "manual_text";

export type DocumentIndexingStatus =
  | "pending"
  | "chunked"
  | "embedded"
  | "skipped"
  | "failed";

export interface DocumentChunkItem {
  id: string;
  document_id: string;
  chunk_index: number;
  section_type: string;
  page_number: number | null;
  chunk_text: string;
  token_count: number;
  chunk_hash: string;
  has_embedding: boolean;
  chunk_metadata: Record<string, unknown>;
}

export interface FinancialDocumentItem {
  id: string;
  account_id: string | null;
  statement_id: string | null;
  raw_financial_record_id: string | null;
  document_type: FinancialDocumentType;
  source_origin: DocumentSourceOrigin;
  title: string;
  document_date: string | null;
  source_ref: string;
  content_hash: string;
  clean_text: string;
  page_count: number | null;
  indexing_status: DocumentIndexingStatus;
  embedding_model: string | null;
  embedding_version: string | null;
  chunk_count: number;
  doc_metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  chunks: DocumentChunkItem[];
}

export interface FinancialDocumentListResponse {
  items: FinancialDocumentItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface TextDocumentIngestRequest {
  title: string;
  raw_text: string;
  source_ref: string;
  document_type?: FinancialDocumentType | null;
  account_id?: string | null;
  auto_index?: boolean;
}

export interface PdfDocumentIngestRequest {
  title: string;
  file_name: string;
  content_base64: string;
  source_ref?: string | null;
  document_type?: FinancialDocumentType | null;
  account_id?: string | null;
  password?: string | null;
  auto_index?: boolean;
}

export interface FinancialDocumentIngestResponse {
  document: FinancialDocumentItem | null;
  skipped: boolean;
  skip_reason: string | null;
  unchanged: boolean;
  embedded_chunks: number;
}

export interface EmbedDocumentResponse {
  document_id: string;
  indexing_status: DocumentIndexingStatus;
  chunk_count: number;
  embedded_chunks: number;
  skipped_unchanged: boolean;
  embedding_model: string | null;
  embedding_version: string | null;
}

export type RagSearchMode = "hybrid" | "semantic" | "keyword";

export interface RetrievedChunkItem {
  chunk_id: string;
  document_id: string;
  document_title: string;
  document_type: FinancialDocumentType;
  source_origin: DocumentSourceOrigin;
  document_date: string | null;
  chunk_index: number;
  section_type: string;
  page_number: number | null;
  chunk_text: string;
  token_count: number;
  semantic_score: number | null;
  keyword_score: number | null;
  hybrid_score: number;
  rerank_score: number | null;
  chunk_metadata: Record<string, unknown>;
}

export interface DocumentSearchResponse {
  query: string;
  mode: string;
  total_hits: number;
  results: RetrievedChunkItem[];
}

export interface DocumentCitationItem {
  citation_label: string;
  document_id: string;
  document_title: string;
  document_type: FinancialDocumentType;
  source_origin: DocumentSourceOrigin;
  document_date: string | null;
  chunk_id: string;
  chunk_index: number;
  section_type: string;
  page_number: number | null;
  excerpt: string;
  relevance_score: number;
}

export interface DocumentQueryRequest {
  question: string;
  mode?: RagSearchMode;
  top_k?: number;
  min_similarity?: number;
  rerank?: boolean;
  generate_answer?: boolean;
  document_types?: FinancialDocumentType[] | null;
}

export interface DocumentQueryResponse {
  question: string;
  mode: string;
  reranked: boolean;
  evidence: RetrievedChunkItem[];
  citations: DocumentCitationItem[];
  answer: string | null;
  answer_generated: boolean;
  sufficient_evidence: boolean;
  used_citation_labels: string[];
  evidence_boundary_note: string;
}

// =============================================================================
// Batch 7: LangGraph Assistant, Conversations, AI Tools, MCP & Evaluation
// =============================================================================

export type AgentIntent = "sql_ledger" | "document_rag" | "hybrid" | "general";
export type AgentConfidence = "high" | "medium" | "low";

export interface AgentToolTraceItem {
  step: number;
  tool_name: string;
  data_source: "sql_ledger" | "document_rag" | "unknown";
  arguments: Record<string, unknown>;
  source_summary: string;
  warnings: string[];
  success: boolean;
  error: string | null;
}

export interface TokenUsageSummary {
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
}

export interface AgentAnswerResponse {
  question: string;
  answer: string;
  intent: AgentIntent;
  grounded: boolean;
  confidence: AgentConfidence;
  needs_clarification: boolean;
  clarification_questions: string[];
  used_tools: string[];
  tool_calls_count: number;
  sources: string[];
  citations: DocumentCitationItem[];
  warnings: string[];
  trace: AgentToolTraceItem[];
  token_usage?: TokenUsageSummary;
  generated_at: string;
}

export interface ConversationMessageItem {
  id: string;
  conversation_id: string;
  role: "user" | "assistant" | "system";
  content: string;
  intent: string | null;
  grounded: boolean;
  confidence: string | null;
  needs_clarification: boolean;
  clarification_questions: string[];
  used_tools: string[];
  sources: string[];
  citations: DocumentCitationItem[];
  warnings: string[];
  trace: AgentToolTraceItem[];
  input_tokens?: number;
  output_tokens?: number;
  total_tokens?: number;
  created_at: string;
}

export interface ConversationItem {
  id: string;
  title: string;
  is_archived: boolean;
  last_message_at: string | null;
  context_summary: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  messages: ConversationMessageItem[];
}

export interface ConversationListResponse {
  items: ConversationItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface ConversationChatRequest {
  question: string;
  conversation_id?: string | null;
  title?: string | null;
  max_steps?: number;
  include_trace?: boolean;
}

export interface ConversationTurnResponse {
  conversation_id: string;
  conversation_title: string;
  history_turns_used: number;
  user_message: ConversationMessageItem;
  assistant_message: ConversationMessageItem;
  agent_response: AgentAnswerResponse;
}

export interface ToolDefinitionSummary {
  name: string;
  description: string;
  data_source: "sql_ledger" | "document_rag";
  read_only: boolean;
  parameters_schema: Record<string, unknown>;
}

export interface ToolCatalogResponse {
  total: number;
  tools: ToolDefinitionSummary[];
}

export interface ToolInvocationResult {
  tool_name: string;
  data_source: "sql_ledger" | "document_rag";
  read_only: boolean;
  executed_at: string;
  source_summary: string;
  warnings: string[];
  data: Record<string, unknown>;
}

export interface McpManifestResponse {
  name?: string;
  tools?: Array<{ name: string; description?: string | null }>;
  resources?: Array<{ uri: string; name?: string | null }>;
  prompts?: Array<{ name: string; description?: string | null }>;
  [key: string]: unknown;
}

export interface AgentEvalCaseItem {
  case_id: string;
  question: string;
  expected_intent: AgentIntent;
  expected_tools: string[];
  expected_key_phrases: string[];
  expect_grounded: boolean;
  expect_clarification: boolean;
  max_steps: number;
}

export interface AgentEvalCaseResultItem {
  case_id: string;
  question: string;
  passed: boolean;
  tool_selection_precision: number;
  tool_selection_recall: number;
  intent_match: boolean;
  grounding_match: boolean;
  clarification_match: boolean;
  phrase_coverage: number;
  latency_ms: number;
  actual_intent: string;
  actual_tools: string[];
  failure_reasons: string[];
}

export interface AgentEvalReportResponse {
  total_cases: number;
  passed_cases: number;
  pass_rate: number;
  mean_tool_precision: number;
  mean_tool_recall: number;
  mean_phrase_coverage: number;
  mean_latency_ms: number;
  case_results: AgentEvalCaseResultItem[];
}


export interface DiscoveredAccountHint {
  account_hint: string;
  suggested_account_type: AccountType;
  suggested_name: string;
  suggested_institution: string | null;
  suggested_currency: string;
  record_count: number;
  sample_subjects: string[];
  latest_received_at: string | null;
  latest_available_balance: string | null;
  already_linked: boolean;
  matched_account_id: string | null;
  matched_account_name: string | null;
}

export interface DiscoveredAccountHintsResponse {
  items: DiscoveredAccountHint[];
  total: number;
  unlinked_count: number;
}


export interface RawRecordTransactionCreateRequest {
  account_id: string;
  direction: TransactionDirection;
  kind: TransactionKind;
  amount: string | number;
  currency?: string | null;
  occurred_at?: string | null;
  merchant_name?: string | null;
  description?: string | null;
  category?: string | null;
  subcategory?: string | null;
  payment_method: PaymentMethod;
  status?: TransactionStatus;
  notes?: string | null;
  confirm_potential_duplicates?: boolean;
}

export interface RawRecordBatchPromoteRequest {
  limit?: number;
  default_account_id?: string | null;
  fallback_to_single_active_account?: boolean;
  confirm_potential_duplicates?: boolean;
  auto_categorize?: boolean;
  use_llm_fallback?: boolean;
}

export interface UnmatchedRawRecordSummary {
  record_id: string;
  subject: string;
  received_at: string;
  account_hint: string | null;
  amount: string | null;
  reason: string;
}

export interface RawRecordBatchPromoteResponse {
  scanned: number;
  promoted: number;
  skipped_existing: number;
  needs_account_review: number;
  duplicates_flagged: number;
  skipped_incomplete: number;
  transactions: TransactionDetailResponse[];
  unmatched_records: UnmatchedRawRecordSummary[];
}

export interface RagBatchPromoteResponse {
  scanned: number;
  promoted: number;
  unchanged: number;
  skipped_noise: number;
  embedded_chunks: number;
  documents: FinancialDocumentItem[];
}

export interface EmailAttachmentDocumentItem {
  id: string;
  raw_financial_record_id: string;
  filename: string;
  mime_type: string;
  file_size: number;
  is_password_protected: boolean;
  password_hint: string | null;
  processing_status: string;
  error_message: string | null;
  email_subject: string | null;
  email_sender: string | null;
  email_classification: string | null;
  received_at: string | null;
  created_at: string;
}

export interface EmailAttachmentDocumentListResponse {
  items: EmailAttachmentDocumentItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface EmailAttachmentIngestRequest {
  password?: string | null;
  account_id?: string | null;
  document_type?: FinancialDocumentType | null;
  auto_index?: boolean;
}

export interface SmartProcessResponse {
  classified_count: number;
  extracted_count: number;
  ignored_count: number;
  failed_count: number;
  items: RawFinancialRecordDetail[];
}

export interface StatementFromAttachmentRequest {
  account_id: string;
  password?: string | null;
  auto_index_rag?: boolean;
  use_llm?: boolean;
}

export interface StatementFromAttachmentResponse {
  statement: StatementItem;
  duplicate_detected: boolean;
  parsed_by: string;
  rag_document_id: string | null;
  embedded_chunks: number;
}
