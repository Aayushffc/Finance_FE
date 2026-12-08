import { ModuleShellPage } from "@/components/ui/coming-soon";

export default function DocumentsPlaceholderPage() {
  return (
    <ModuleShellPage
      title="Financial Documents & RAG"
      subtitle="Inspect in-memory parsed PDF statements, emails, section chunks, and hybrid search."
      batchLabel="Upcoming: Phase 6 Batch 6"
      summary="Document ingestion (/documents/ingest-pdf, /ingest-raw-record) and citation-backed RAG (/documents/query) are ready to plug into this library."
    />
  );
}
