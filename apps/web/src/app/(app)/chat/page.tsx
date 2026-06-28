import { MessageSquare } from 'lucide-react';
import { ComingSoon } from '@/components/coming-soon';

export default function ChatPage() {
  return (
    <ComingSoon
      title="Chat"
      description="Ask questions and get answers grounded in your documents."
      icon={MessageSquare}
      note="Retrieval-augmented chat with streaming and citations lands in a later phase."
    />
  );
}
