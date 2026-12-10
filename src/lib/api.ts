import type {
  AccountBalanceSummary,
  AccountType,
  AgentAnswerResponse,
  AgentEvalCaseItem,
  AgentEvalReportResponse,
  AIObservabilityMetrics,
  ApiErrorBody,
  AttachmentInspectionResponse,
  AuthTokenResponse,
  CategoryOverrideRequest,
  CategoryTaxonomyResponse,
  ConnectionListResponse,
  ConnectionProvider,
  ConversationChatRequest,
  ConversationItem,
  ConversationListResponse,
  ConversationTurnResponse,
  CreditCardCreateRequest,
  CreditCardCycleSummaryResponse,
  CreditCardItem,
  CreditCardListResponse,
  CreditCardUpdateRequest,
  DashboardOverviewResponse,
  DbHealthResponse,
  DisconnectResponse,
  DiscoveredAccountHintsResponse,
  DocumentIndexingStatus,
  DocumentQueryRequest,
  DocumentQueryResponse,
  DocumentSearchResponse,
  DuplicateScanResponse,
  EmailAttachmentDocumentListResponse,
  EmailAttachmentIngestRequest,
  EmailSyncStateResponse,
  EmbedDocumentResponse,
  FinancialAccountCreateRequest,
  FinancialAccountItem,
  FinancialAccountListResponse,
  FinancialAccountUpdateRequest,
  FinancialConnection,
  FinancialDocumentIngestResponse,
  FinancialDocumentItem,
  FinancialDocumentListResponse,
  FinancialDocumentType,
  GmailBackfillRequest,
  GmailConnectResponse,
  GmailProfileVerifyResponse,
  GmailSyncRequest,
  GmailSyncSummaryResponse,
  HealthResponse,
  IngestionJob,
  IngestionJobListResponse,
  MatchReviewQueueResponse,
  MatchStatus,
  McpManifestResponse,
  MerchantAliasItem,
  MerchantCreateRequest,
  MerchantItem,
  MerchantListResponse,
  MerchantResolutionResponse,
  MerchantUpdateRequest,
  NormalizedTransactionResult,
  PdfDocumentIngestRequest,
  PendingToSettledScanResponse,
  RagBatchPromoteResponse,
  RagSearchMode,
  RawRecordBatchPromoteRequest,
  RawRecordBatchPromoteResponse,
  RawRecordListResponse,
  RawRecordTransactionCreateRequest,
  RecordStageRunResponse,
  RecurrenceFrequency,
  RecurringDetectionResponse,
  RecurringForecastResponse,
  RecurringPatternKind,
  RefundMatchScanResponse,
  ScheduledSpendCreateRequest,
  ScheduledSpendItem,
  ScheduledSpendListResponse,
  ScheduledSpendUpdateRequest,
  SmartProcessResponse,
  StatementCreateResponse,
  StatementFromAttachmentRequest,
  StatementFromAttachmentResponse,
  StatementImportCommitRequest,
  StatementImportCommitResponse,
  StatementImportPreviewRequest,
  StatementImportPreviewResponse,
  StatementLineInput,
  StatementListResponse,
  StatementProcessingStatus,
  StatementReconcileLinesResponse,
  StatementReconciliationResponse,
  StatementType,
  StatementUploadRequest,
  TextDocumentIngestRequest,
  ToolCatalogResponse,
  ToolInvocationResult,
  TransactionBatchCategorizeResponse,
  TransactionCategorizationResult,
  TransactionCategorizeApplyResponse,
  TransactionCategorizeRequest,
  TransactionCreateRequest,
  TransactionCreateResponse,
  TransactionDetailResponse,
  TransactionDirection,
  TransactionKind,
  TransactionListResponse,
  TransactionMatchItem,
  TransactionMatchListResponse,
  TransactionNormalizeRequest,
  TransactionStatus,
  TransactionUpdateRequest,
  TransferCreateRequest,
  TransferItem,
  TransferListResponse,
  TransferStatus,
  TransferType,
  UserProfile,
  UserProfileUpdateRequest,
} from "@/types/api";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000"
).replace(/\/$/, "");

const API_V1_PREFIX = process.env.NEXT_PUBLIC_API_V1_PREFIX ?? "/api/v1";

export const BACKEND_ORIGIN = API_BASE_URL;
export const API_ROOT = `${API_BASE_URL}${API_V1_PREFIX}`;
export const ACCESS_TOKEN_STORAGE_KEY = "finsight_access_token";

export function getStoredAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
}

export function setStoredAccessToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, token);
  } else {
    window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
  }
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;
  readonly requestId: string | null;

  constructor(
    message: string,
    options: {
      status: number;
      code: string;
      details?: unknown;
      requestId?: string | null;
    },
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = options.status;
    this.code = options.code;
    this.details = options.details;
    this.requestId = options.requestId ?? null;
  }
}

export async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_ROOT}${path}`;
  const token = getStoredAccessToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers,
      cache: "no-store",
    });
  } catch (err) {
    throw new ApiClientError(
      err instanceof Error ? `Network error reaching ${url}: ${err.message}` : "Network error",
      { status: 0, code: "network_error" },
    );
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  if (!response.ok) {
    const errBody = (parsed && typeof parsed === "object" ? parsed : {}) as ApiErrorBody;
    throw new ApiClientError(
      errBody.error?.message ?? `Request failed with HTTP ${response.status}`,
      {
        status: response.status,
        code: errBody.error?.code ?? `http_${response.status}`,
        details: errBody.error?.details,
        requestId: errBody.error?.request_id ?? response.headers.get("x-request-id"),
      },
    );
  }

  return parsed as T;
}

// Health
export function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/health");
}

export function fetchDbHealth(): Promise<DbHealthResponse> {
  return requestJson<DbHealthResponse>("/health/db");
}

// Auth & User Profile
export function registerUser(payload: {
  email: string;
  password: string;
  full_name?: string;
  default_currency?: string;
  timezone?: string;
}): Promise<AuthTokenResponse> {
  return requestJson<AuthTokenResponse>("/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthTokenResponse> {
  return requestJson<AuthTokenResponse>("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function startGoogleLogin(options?: {
  loginHint?: string;
  nextUrl?: string;
}): Promise<GmailConnectResponse> {
  const params = new URLSearchParams();
  if (options?.loginHint?.trim()) params.set("login_hint", options.loginHint.trim());
  if (options?.nextUrl) params.set("next_url", options.nextUrl);
  const query = params.toString();
  return requestJson<GmailConnectResponse>(`/auth/google/start${query ? `?${query}` : ""}`);
}

export function fetchMe(): Promise<UserProfile> {
  return requestJson<UserProfile>("/auth/me");
}

export function updateMe(payload: UserProfileUpdateRequest): Promise<UserProfile> {
  return requestJson<UserProfile>("/auth/me", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function logoutUser(): Promise<{ logged_out: boolean }> {
  return requestJson<{ logged_out: boolean }>("/auth/logout", { method: "POST" });
}

// Integrations (Gmail OAuth)
export function listConnections(provider?: ConnectionProvider): Promise<ConnectionListResponse> {
  const qs = provider ? `?provider=${encodeURIComponent(provider)}` : "";
  return requestJson<ConnectionListResponse>(`/integrations${qs}`);
}

export function startGmailConnect(options?: {
  loginHint?: string;
  nextUrl?: string;
}): Promise<GmailConnectResponse> {
  const params = new URLSearchParams();
  if (options?.loginHint?.trim()) {
    params.set("login_hint", options.loginHint.trim());
  }
  if (options?.nextUrl) {
    params.set("next_url", options.nextUrl);
  }
  const query = params.toString();
  return requestJson<GmailConnectResponse>(`/integrations/gmail/connect${query ? `?${query}` : ""}`);
}

export function getConnection(connectionId: string): Promise<FinancialConnection> {
  return requestJson<FinancialConnection>(`/integrations/${encodeURIComponent(connectionId)}`);
}

export function verifyGmailConnection(connectionId: string): Promise<GmailProfileVerifyResponse> {
  return requestJson<GmailProfileVerifyResponse>(
    `/integrations/${encodeURIComponent(connectionId)}/verify`,
    { method: "POST" },
  );
}

export function disconnectConnection(connectionId: string): Promise<DisconnectResponse> {
  return requestJson<DisconnectResponse>(`/integrations/${encodeURIComponent(connectionId)}`, {
    method: "DELETE",
  });
}

// Ingestion & Sync
export function syncGmailMessages(payload: GmailSyncRequest): Promise<GmailSyncSummaryResponse> {
  return requestJson<GmailSyncSummaryResponse>("/ingestion/gmail/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function enqueueGmailBackfill(payload: GmailBackfillRequest): Promise<IngestionJob> {
  return requestJson<IngestionJob>("/ingestion/gmail/sync/jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function getIngestionJob(jobId: string): Promise<IngestionJob> {
  return requestJson<IngestionJob>(`/ingestion/jobs/${encodeURIComponent(jobId)}`);
}

export function getSyncState(connectionId: string): Promise<EmailSyncStateResponse> {
  return requestJson<EmailSyncStateResponse>(
    `/ingestion/sync-state/${encodeURIComponent(connectionId)}`,
  );
}

export function listIngestionJobs(options?: {
  connectionId?: string;
  limit?: number;
}): Promise<IngestionJobListResponse> {
  const params = new URLSearchParams();
  if (options?.connectionId) params.set("connection_id", options.connectionId);
  if (options?.limit) params.set("limit", String(options.limit));
  const query = params.toString();
  return requestJson<IngestionJobListResponse>(`/ingestion/jobs${query ? `?${query}` : ""}`);
}

export function retryIngestionJob(jobId: string): Promise<GmailSyncSummaryResponse> {
  return requestJson<GmailSyncSummaryResponse>(
    `/ingestion/jobs/${encodeURIComponent(jobId)}/retry`,
    { method: "POST" },
  );
}

// Dashboard Insights & AI Observability
export function getDashboardOverview(months = 6): Promise<DashboardOverviewResponse> {
  return requestJson<DashboardOverviewResponse>(`/insights/dashboard?months=${months}`);
}

export function getAIMetrics(): Promise<AIObservabilityMetrics> {
  return requestJson<AIObservabilityMetrics>("/assistant/metrics");
}

function buildQuery(paramsObj: Record<string, string | number | boolean | null | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, val] of Object.entries(paramsObj)) {
    if (val !== undefined && val !== null && val !== "") {
      params.set(key, String(val));
    }
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

// =============================================================================
// Batch 4: Transactions, Normalization, Merchants, Categorization & Review
// =============================================================================

export function listTransactions(filters?: {
  account_id?: string;
  kind?: TransactionKind;
  direction?: TransactionDirection;
  category?: string;
  status?: TransactionStatus;
  start_at?: string;
  end_at?: string;
  limit?: number;
  offset?: number;
}): Promise<TransactionListResponse> {
  return requestJson<TransactionListResponse>(`/transactions${buildQuery(filters ?? {})}`);
}

export function createTransaction(
  payload: TransactionCreateRequest,
): Promise<TransactionCreateResponse> {
  return requestJson<TransactionCreateResponse>("/transactions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateTransaction(
  transactionId: string,
  payload: TransactionUpdateRequest,
): Promise<TransactionDetailResponse> {
  return requestJson<TransactionDetailResponse>(
    `/transactions/${encodeURIComponent(transactionId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function deleteTransaction(transactionId: string): Promise<void> {
  return requestJson<void>(`/transactions/${encodeURIComponent(transactionId)}`, {
    method: "DELETE",
  });
}

export function normalizePreview(
  payload: TransactionNormalizeRequest,
): Promise<NormalizedTransactionResult> {
  return requestJson<NormalizedTransactionResult>("/transactions/normalize", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function normalizeExistingTransaction(
  transactionId: string,
): Promise<TransactionDetailResponse> {
  return requestJson<TransactionDetailResponse>(
    `/transactions/${encodeURIComponent(transactionId)}/normalize`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        preserve_original_in_notes: true,
        update_primary_source_reference: true,
      }),
    },
  );
}

export function resolveTransactionMerchant(
  transactionId: string,
  applyCategoryIfEmpty = true,
): Promise<TransactionDetailResponse> {
  return requestJson<TransactionDetailResponse>(
    `/transactions/${encodeURIComponent(transactionId)}/resolve-merchant?apply_category_if_empty=${applyCategoryIfEmpty}`,
    { method: "POST" },
  );
}

export function categorizeTransaction(
  transactionId: string,
  options?: { overwrite?: boolean; use_llm_fallback?: boolean; resolve_merchant_first?: boolean },
): Promise<TransactionCategorizeApplyResponse> {
  return requestJson<TransactionCategorizeApplyResponse>(
    `/transactions/${encodeURIComponent(transactionId)}/categorize`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        overwrite: options?.overwrite ?? true,
        use_llm_fallback: options?.use_llm_fallback ?? false,
        resolve_merchant_first: options?.resolve_merchant_first ?? true,
      }),
    },
  );
}

export function batchCategorizeTransactions(options?: {
  limit?: number;
  overwrite?: boolean;
  use_llm_fallback?: boolean;
}): Promise<TransactionBatchCategorizeResponse> {
  return requestJson<TransactionBatchCategorizeResponse>("/transactions/categorize-batch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      limit: options?.limit ?? 100,
      overwrite: options?.overwrite ?? false,
      use_llm_fallback: options?.use_llm_fallback ?? false,
    }),
  });
}

export function overrideTransactionCategory(
  transactionId: string,
  payload: CategoryOverrideRequest,
): Promise<TransactionCategorizeApplyResponse> {
  return requestJson<TransactionCategorizeApplyResponse>(
    `/transactions/${encodeURIComponent(transactionId)}/category-override`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function listCategoryTaxonomy(): Promise<CategoryTaxonomyResponse> {
  return requestJson<CategoryTaxonomyResponse>("/categories");
}

export function classifyTransactionPreview(
  payload: TransactionCategorizeRequest,
): Promise<TransactionCategorizationResult> {
  return requestJson<TransactionCategorizationResult>("/categories/classify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function listMerchants(filters?: {
  search?: string;
  category?: string;
  limit?: number;
  offset?: number;
}): Promise<MerchantListResponse> {
  return requestJson<MerchantListResponse>(`/merchants${buildQuery(filters ?? {})}`);
}

export function createMerchant(payload: MerchantCreateRequest): Promise<MerchantItem> {
  return requestJson<MerchantItem>("/merchants", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateMerchant(
  merchantId: string,
  payload: MerchantUpdateRequest,
): Promise<MerchantItem> {
  return requestJson<MerchantItem>(`/merchants/${encodeURIComponent(merchantId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function addMerchantAlias(
  merchantId: string,
  rawPattern: string,
): Promise<MerchantAliasItem> {
  return requestJson<MerchantAliasItem>(
    `/merchants/${encodeURIComponent(merchantId)}/aliases`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ raw_pattern: rawPattern, source_type: "manual" }),
    },
  );
}

export function mergeMerchants(
  targetMerchantId: string,
  sourceMerchantId: string,
): Promise<MerchantItem> {
  return requestJson<MerchantItem>(
    `/merchants/${encodeURIComponent(targetMerchantId)}/merge`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source_merchant_id: sourceMerchantId }),
    },
  );
}

export function resolveMerchantText(payload: {
  raw_merchant_name?: string;
  description?: string;
  auto_create?: boolean;
}): Promise<MerchantResolutionResponse> {
  return requestJson<MerchantResolutionResponse>("/merchants/resolve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, auto_create: payload.auto_create ?? false }),
  });
}

// Review Queue & Raw Financial Records
export function getMatchReviewQueue(filters?: {
  limit?: number;
  offset?: number;
}): Promise<MatchReviewQueueResponse> {
  return requestJson<MatchReviewQueueResponse>(
    `/transaction-matches/review-queue${buildQuery(filters ?? {})}`,
  );
}

export function listTransactionMatches(filters?: {
  status?: MatchStatus;
  limit?: number;
  offset?: number;
}): Promise<TransactionMatchListResponse> {
  return requestJson<TransactionMatchListResponse>(
    `/transaction-matches${buildQuery(filters ?? {})}`,
  );
}

export function confirmTransactionMatch(
  matchId: string,
  reason?: string,
): Promise<TransactionMatchItem> {
  return requestJson<TransactionMatchItem>(
    `/transaction-matches/${encodeURIComponent(matchId)}/confirm`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reason || null }),
    },
  );
}

export function rejectTransactionMatch(
  matchId: string,
  reason?: string,
): Promise<TransactionMatchItem> {
  return requestJson<TransactionMatchItem>(
    `/transaction-matches/${encodeURIComponent(matchId)}/reject`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reason || null }),
    },
  );
}

export function scanDuplicates(autoMerge = false): Promise<DuplicateScanResponse> {
  return requestJson<DuplicateScanResponse>("/transaction-matches/duplicates/scan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      window_hours: 72,
      auto_merge_high_confidence: autoMerge,
      limit: 200,
    }),
  });
}

export function matchRefunds(autoConfirm = true): Promise<RefundMatchScanResponse> {
  return requestJson<RefundMatchScanResponse>("/transaction-matches/refunds/match", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lookback_days: 45, auto_confirm: autoConfirm, limit: 100 }),
  });
}

export function matchPendingTransactions(
  autoConfirmExact = true,
): Promise<PendingToSettledScanResponse> {
  return requestJson<PendingToSettledScanResponse>("/transaction-matches/pending/match", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ window_hours: 96, auto_confirm_exact: autoConfirmExact, limit: 200 }),
  });
}

export function listRawRecords(filters?: {
  processing_status?: string;
  classification?: string;
  limit?: number;
  offset?: number;
}): Promise<RawRecordListResponse> {
  return requestJson<RawRecordListResponse>(`/ingestion/records${buildQuery(filters ?? {})}`);
}

export function classifyPendingRawRecords(limit = 100): Promise<RecordStageRunResponse> {
  return requestJson<RecordStageRunResponse>("/ingestion/records/classify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ limit }),
  });
}

export function extractPendingRawRecords(
  useLlmFallback = false,
  limit = 100,
): Promise<RecordStageRunResponse> {
  return requestJson<RecordStageRunResponse>("/ingestion/records/extract", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ limit, use_llm_fallback: useLlmFallback }),
  });
}

export function retryFailedRawRecords(
  useLlmFallback = false,
  limit = 100,
): Promise<RecordStageRunResponse> {
  return requestJson<RecordStageRunResponse>("/ingestion/records/retry-failed", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ limit, use_llm_fallback: useLlmFallback }),
  });
}

export function smartProcessRawRecords(options?: {
  use_llm_fallback?: boolean;
  limit?: number;
}): Promise<SmartProcessResponse> {
  return requestJson<SmartProcessResponse>("/ingestion/records/smart-process", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      limit: options?.limit ?? 100,
      use_llm_fallback: options?.use_llm_fallback ?? true,
    }),
  });
}

export function ignoreRawRecord(recordId: string): Promise<RawRecordListResponse["items"][number]> {
  return requestJson<RawRecordListResponse["items"][number]>(
    `/ingestion/records/${encodeURIComponent(recordId)}/ignore`,
    { method: "POST" },
  );
}

export function ignoreRawRecordsBatch(recordIds: string[]): Promise<{ ignored_count: number }> {
  return requestJson<{ ignored_count: number }>("/ingestion/records/ignore-batch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ record_ids: recordIds }),
  });
}

export function inspectRawAttachment(
  recordId: string,
  attachmentId: string,
): Promise<AttachmentInspectionResponse> {
  return requestJson<AttachmentInspectionResponse>(
    `/ingestion/records/${encodeURIComponent(recordId)}/attachments/${encodeURIComponent(attachmentId)}/inspect`,
    { method: "POST" },
  );
}

// =============================================================================
// Batch 5: Accounts, Credit Cards, Transfers, Statements & Recurring Cashflow
// =============================================================================

export function getAccountsSummary(): Promise<AccountBalanceSummary> {
  return requestJson<AccountBalanceSummary>("/accounts/summary");
}

export function getDiscoveredAccountHints(): Promise<DiscoveredAccountHintsResponse> {
  return requestJson<DiscoveredAccountHintsResponse>("/accounts/discovered-hints");
}

export function listAccounts(filters?: {
  account_type?: AccountType;
  active_only?: boolean;
}): Promise<FinancialAccountListResponse> {
  return requestJson<FinancialAccountListResponse>(`/accounts${buildQuery(filters ?? {})}`);
}

export function createAccount(
  payload: FinancialAccountCreateRequest,
): Promise<FinancialAccountItem> {
  return requestJson<FinancialAccountItem>("/accounts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateAccount(
  accountId: string,
  payload: FinancialAccountUpdateRequest,
): Promise<FinancialAccountItem> {
  return requestJson<FinancialAccountItem>(`/accounts/${encodeURIComponent(accountId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function listCreditCards(activeOnly = true): Promise<CreditCardListResponse> {
  return requestJson<CreditCardListResponse>(
    `/credit-cards${buildQuery({ active_only: activeOnly })}`,
  );
}

export function createCreditCard(payload: CreditCardCreateRequest): Promise<CreditCardItem> {
  return requestJson<CreditCardItem>("/credit-cards", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateCreditCard(
  cardId: string,
  payload: CreditCardUpdateRequest,
): Promise<CreditCardItem> {
  return requestJson<CreditCardItem>(`/credit-cards/${encodeURIComponent(cardId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function getCreditCardCycle(cardId: string): Promise<CreditCardCycleSummaryResponse> {
  return requestJson<CreditCardCycleSummaryResponse>(
    `/credit-cards/${encodeURIComponent(cardId)}/cycle`,
  );
}

export function listTransfers(filters?: {
  transfer_type?: TransferType;
  status?: TransferStatus;
  account_id?: string;
  limit?: number;
  offset?: number;
}): Promise<TransferListResponse> {
  return requestJson<TransferListResponse>(`/transfers${buildQuery(filters ?? {})}`);
}

export function createTransfer(payload: TransferCreateRequest): Promise<TransferItem> {
  return requestJson<TransferItem>("/transfers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function reverseTransfer(transferId: string, notes?: string): Promise<TransferItem> {
  return requestJson<TransferItem>(`/transfers/${encodeURIComponent(transferId)}/reverse`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ notes: notes || null }),
  });
}

export function listStatements(filters?: {
  account_id?: string;
  statement_type?: StatementType;
  processing_status?: StatementProcessingStatus;
  limit?: number;
  offset?: number;
}): Promise<StatementListResponse> {
  return requestJson<StatementListResponse>(`/statements${buildQuery(filters ?? {})}`);
}

export function uploadStatement(
  payload: StatementUploadRequest,
): Promise<StatementCreateResponse> {
  return requestJson<StatementCreateResponse>("/statements/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function importStatementFromAttachment(
  attachmentId: string,
  payload: StatementFromAttachmentRequest,
): Promise<StatementFromAttachmentResponse> {
  return requestJson<StatementFromAttachmentResponse>(
    `/statements/from-email-attachment/${encodeURIComponent(attachmentId)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function reconcileStatement(
  statementId: string,
): Promise<StatementReconciliationResponse> {
  return requestJson<StatementReconciliationResponse>(
    `/statements/${encodeURIComponent(statementId)}/reconcile`,
  );
}

export function previewStatementImport(
  payload: StatementImportPreviewRequest,
): Promise<StatementImportPreviewResponse> {
  return requestJson<StatementImportPreviewResponse>("/statements/import/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function previewAttachmentStatementImport(
  attachmentId: string,
  payload?: { account_id?: string | null; password?: string | null; use_llm?: boolean },
): Promise<StatementImportPreviewResponse> {
  return requestJson<StatementImportPreviewResponse>(
    `/statements/import/preview-attachment/${encodeURIComponent(attachmentId)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload ?? { use_llm: true }),
    },
  );
}

export function commitStatementImport(
  payload: StatementImportCommitRequest,
): Promise<StatementImportCommitResponse> {
  return requestJson<StatementImportCommitResponse>("/statements/import/commit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function reconcileStatementLines(
  statementId: string,
  lines: StatementLineInput[],
  createMissingTransactions = false,
): Promise<StatementReconcileLinesResponse> {
  return requestJson<StatementReconcileLinesResponse>(
    `/statements/${encodeURIComponent(statementId)}/reconcile-lines`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lines,
        window_hours: 72,
        create_missing_transactions: createMissingTransactions,
      }),
    },
  );
}

export function listRecurringRules(filters?: {
  pattern_kind?: RecurringPatternKind;
  frequency?: RecurrenceFrequency;
  active_only?: boolean;
  limit?: number;
  offset?: number;
}): Promise<ScheduledSpendListResponse> {
  return requestJson<ScheduledSpendListResponse>(`/recurring${buildQuery(filters ?? {})}`);
}

export function createRecurringRule(
  payload: ScheduledSpendCreateRequest,
): Promise<ScheduledSpendItem> {
  return requestJson<ScheduledSpendItem>("/recurring", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateRecurringRule(
  ruleId: string,
  payload: ScheduledSpendUpdateRequest,
): Promise<ScheduledSpendItem> {
  return requestJson<ScheduledSpendItem>(`/recurring/${encodeURIComponent(ruleId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function deleteRecurringRule(ruleId: string): Promise<void> {
  return requestJson<void>(`/recurring/${encodeURIComponent(ruleId)}`, {
    method: "DELETE",
  });
}

export function detectRecurringPatterns(options?: {
  account_id?: string | null;
  min_occurrences?: number;
  persist?: boolean;
}): Promise<RecurringDetectionResponse> {
  return requestJson<RecurringDetectionResponse>("/recurring/detect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      account_id: options?.account_id ?? null,
      min_occurrences: options?.min_occurrences ?? 2,
      persist: options?.persist ?? true,
    }),
  });
}

export function getRecurringForecast(horizonDays = 30): Promise<RecurringForecastResponse> {
  return requestJson<RecurringForecastResponse>(
    `/recurring/forecast?horizon_days=${horizonDays}`,
  );
}

// =============================================================================
// Batch 6: Financial Documents & Hybrid RAG
// =============================================================================

export function listDocuments(filters?: {
  document_type?: FinancialDocumentType;
  indexing_status?: DocumentIndexingStatus;
  account_id?: string;
  limit?: number;
  offset?: number;
}): Promise<FinancialDocumentListResponse> {
  return requestJson<FinancialDocumentListResponse>(`/documents${buildQuery(filters ?? {})}`);
}

export function getDocument(documentId: string): Promise<FinancialDocumentItem> {
  return requestJson<FinancialDocumentItem>(`/documents/${encodeURIComponent(documentId)}`);
}

export function ingestTextDocument(
  payload: TextDocumentIngestRequest,
): Promise<FinancialDocumentIngestResponse> {
  return requestJson<FinancialDocumentIngestResponse>("/documents/ingest-text", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function ingestPdfDocument(
  payload: PdfDocumentIngestRequest,
): Promise<FinancialDocumentIngestResponse> {
  return requestJson<FinancialDocumentIngestResponse>("/documents/ingest-pdf", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function ingestRawRecordToDocument(
  rawRecordId: string,
  autoIndex = true,
): Promise<FinancialDocumentIngestResponse> {
  return requestJson<FinancialDocumentIngestResponse>(
    `/documents/ingest-raw-record/${encodeURIComponent(rawRecordId)}?auto_index=${autoIndex}`,
    { method: "POST" },
  );
}

export function embedDocument(documentId: string, force = false): Promise<EmbedDocumentResponse> {
  return requestJson<EmbedDocumentResponse>(
    `/documents/${encodeURIComponent(documentId)}/embed`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ force }),
    },
  );
}

export function searchDocuments(payload: {
  query: string;
  mode?: RagSearchMode;
  top_k?: number;
  rerank?: boolean;
  document_types?: FinancialDocumentType[] | null;
}): Promise<DocumentSearchResponse> {
  return requestJson<DocumentSearchResponse>("/documents/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: payload.query,
      mode: payload.mode ?? "hybrid",
      top_k: payload.top_k ?? 6,
      rerank: payload.rerank ?? true,
      document_types: payload.document_types ?? null,
    }),
  });
}

export function queryDocumentsRag(payload: DocumentQueryRequest): Promise<DocumentQueryResponse> {
  return requestJson<DocumentQueryResponse>("/documents/query", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

// =============================================================================
// Batch 7: LangGraph Assistant, Conversations, AI Tools, MCP & Evaluation
// =============================================================================

export function listConversations(options?: {
  include_archived?: boolean;
  limit?: number;
}): Promise<ConversationListResponse> {
  return requestJson<ConversationListResponse>(
    `/assistant/conversations${buildQuery(options ?? {})}`,
  );
}

export function createConversation(title?: string | null): Promise<ConversationItem> {
  return requestJson<ConversationItem>("/assistant/conversations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: title || null }),
  });
}

export function getConversation(conversationId: string): Promise<ConversationItem> {
  return requestJson<ConversationItem>(
    `/assistant/conversations/${encodeURIComponent(conversationId)}`,
  );
}

export function archiveConversation(conversationId: string): Promise<ConversationItem> {
  return requestJson<ConversationItem>(
    `/assistant/conversations/${encodeURIComponent(conversationId)}`,
    { method: "DELETE" },
  );
}

export function chatWithAssistant(
  payload: ConversationChatRequest,
): Promise<ConversationTurnResponse> {
  return requestJson<ConversationTurnResponse>("/assistant/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function askAssistantOneShot(question: string): Promise<AgentAnswerResponse> {
  return requestJson<AgentAnswerResponse>("/assistant/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, include_trace: true }),
  });
}

export function listAiTools(): Promise<ToolCatalogResponse> {
  return requestJson<ToolCatalogResponse>("/ai-tools");
}

export function invokeAiTool(
  toolName: string,
  args: Record<string, unknown> = {},
): Promise<ToolInvocationResult> {
  return requestJson<ToolInvocationResult>("/ai-tools/invoke", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tool_name: toolName, arguments: args }),
  });
}

export function getMcpManifest(): Promise<McpManifestResponse> {
  return requestJson<McpManifestResponse>("/mcp/manifest");
}

export function listAgentBenchmarkCases(): Promise<AgentEvalCaseItem[]> {
  return requestJson<AgentEvalCaseItem[]>("/evaluation/benchmark-cases");
}

export function runAgentEvaluationSuite(): Promise<AgentEvalReportResponse> {
  return requestJson<AgentEvalReportResponse>("/evaluation/run-agent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
}

// Batch 2 Promotion Helpers (Raw Record -> Ledger & Selective RAG)
export function normalizeRawRecordPreview(
  rawRecordId: string,
): Promise<NormalizedTransactionResult> {
  return requestJson<NormalizedTransactionResult>(
    `/transactions/normalize-record/${encodeURIComponent(rawRecordId)}`,
    { method: "POST" },
  );
}

export function promoteRawRecordToTransaction(
  rawRecordId: string,
  payload: RawRecordTransactionCreateRequest,
  autoCategorize = true,
): Promise<TransactionCreateResponse> {
  return requestJson<TransactionCreateResponse>(
    `/transactions/from-raw-record/${encodeURIComponent(rawRecordId)}?auto_categorize=${autoCategorize}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export function promoteRawRecordsBatch(
  payload: RawRecordBatchPromoteRequest = {},
): Promise<RawRecordBatchPromoteResponse> {
  return requestJson<RawRecordBatchPromoteResponse>("/transactions/promote-batch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function promoteDocumentsBatch(
  options?: { limit?: number; auto_index?: boolean },
): Promise<RagBatchPromoteResponse> {
  return requestJson<RagBatchPromoteResponse>("/documents/promote-batch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      limit: options?.limit ?? 100,
      auto_index: options?.auto_index ?? true,
    }),
  });
}

export function listEmailAttachments(filters?: {
  processing_status?: string;
  limit?: number;
  offset?: number;
}): Promise<EmailAttachmentDocumentListResponse> {
  return requestJson<EmailAttachmentDocumentListResponse>(
    `/documents/email-attachments${buildQuery(filters ?? {})}`,
  );
}

export function ingestEmailAttachment(
  attachmentId: string,
  payload: EmailAttachmentIngestRequest = {},
): Promise<FinancialDocumentIngestResponse> {
  return requestJson<FinancialDocumentIngestResponse>(
    `/documents/email-attachments/${encodeURIComponent(attachmentId)}/ingest`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
}

export async function openEmailAttachmentInTab(
  attachmentId: string,
  password?: string | null,
): Promise<void> {
  const url = `${API_ROOT}/documents/email-attachments/${encodeURIComponent(attachmentId)}/view`;
  const token = getStoredAccessToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({ password: password?.trim() || null }),
    cache: "no-store",
  });
  if (!response.ok) {
    let message = `Could not open PDF (${response.status}).`;
    try {
      const errBody = (await response.json()) as { error?: { message?: string } };
      if (errBody?.error?.message) {
        message = errBody.error.message;
      }
    } catch {
      // Ignore parse error on non-JSON failure.
    }
    throw new ApiClientError(message, { status: response.status, code: "attachment_open_failed" });
  }
  const blob = await response.blob();
  const blobUrl = window.URL.createObjectURL(blob);
  window.open(blobUrl, "_blank", "noopener,noreferrer");
  window.setTimeout(() => window.URL.revokeObjectURL(blobUrl), 60_000);
}
