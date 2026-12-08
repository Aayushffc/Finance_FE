import { ModuleShellPage } from "@/components/ui/coming-soon";

export default function AssistantPlaceholderPage() {
  return (
    <ModuleShellPage
      title="AI Financial Assistant"
      subtitle="Multi-turn LangGraph Q&A over SQL ledger tools and hybrid document RAG citations."
      batchLabel="Upcoming: Phase 6 Batch 7"
      summary="Backend endpoints (/api/v1/assistant/chat, /conversations, /ask) are live and ready to be wired into this conversational interface."
    />
  );
}
