import React, { useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { Button, Card, Input, PageHeader } from '../../components/ui/Primitives.tsx';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  source?: string;
}

const PRESET_PROMPTS = [
  { mode: 'explain_announcement', label: 'Explain latest announcements', prompt: 'Summarize the latest announcements for my section and what I need to acknowledge.' },
  { mode: 'summarize_responsibilities', label: 'Summarize my responsibilities', prompt: 'List my upcoming deadlines and group responsibilities.' },
  { mode: 'explain_group_progress', label: 'Explain group progress', prompt: 'How is my current assignment group progressing?' },
  { mode: 'prepare_cv', label: 'Help prepare a CV bullet', prompt: 'Help me turn my distributed systems lab work into 2 strong CV bullets.' },
  { mode: 'recommend_lessons', label: 'Recommend development lessons', prompt: 'Which Student Development modules should I prioritize this week?' },
  { mode: 'draft_communication', label: 'Draft professional message', prompt: 'Draft a polite email to my professor asking to clarify an assignment requirement.' },
];

export function StudentAssistant() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text: 'Ask about your section announcements, group progress, upcoming deadlines, CV phrasing, or Student Development lessons.',
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  async function sendPrompt(prompt: string, mode = 'general') {
    if (!prompt.trim() || busy) return;
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, sender: 'user', text: prompt.trim() };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setBusy(true);

    try {
      const res = await apiRequest<{ text: string; source: string }>('/api/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({ prompt: prompt.trim(), mode }),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: 'assistant',
          text: res.text,
          source: res.source === 'gemini' ? 'Assistant · Live' : 'Assistant · Offline Mode',
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          sender: 'assistant',
          text: err instanceof Error ? err.message : 'Unable to reach assistant right now.',
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    sendPrompt(input, 'general');
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Assistant"
        subtitle="Role-aware academic helper grounded in your real announcements, groups, and responsibilities. Ordinary workflows never depend on AI."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#66615B]">
            Quick Capabilities
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
            {PRESET_PROMPTS.map((item) => (
              <button
                key={item.mode}
                type="button"
                disabled={busy}
                onClick={() => sendPrompt(item.prompt, item.mode)}
                className="flex min-h-[44px] items-center gap-2.5 rounded-xl border border-[#E7E0D7] bg-white px-3.5 py-2.5 text-left text-xs font-medium text-[#111111] transition-colors hover:border-[#111111] disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#EA580C]" />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-8">
          <Card className="flex min-h-[440px] flex-col justify-between gap-4">
            <div className="flex-1 space-y-3 overflow-y-auto pr-1">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-2xl border px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                    m.sender === 'user'
                      ? 'ml-auto max-w-[85%] border-[#111111] bg-[#111111] text-[#FAF7F2]'
                      : 'mr-auto max-w-[92%] border-[#E7E0D7] bg-[#FAF7F2] text-[#111111]'
                  }`}
                >
                  {m.text}
                  {m.source && (
                    <p className="mt-2 font-mono text-[11px] text-[#66615B]">{m.source}</p>
                  )}
                </div>
              ))}
              {busy && (
                <div className="mr-auto rounded-2xl border border-[#E7E0D7] bg-[#FAF7F2] px-4 py-3 text-xs text-[#66615B]">
                  Drafting response...
                </div>
              )}
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-2 border-t border-[#E7E0D7] pt-3 sm:flex-row">
              <Input
                aria-label="Ask the ClassFlow assistant"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about deadlines, announcements, CV bullets, or lessons..."
              />
              <Button type="submit" variant="accent" disabled={busy || !input.trim()}>
                <Send className="h-4 w-4" />
                <span>Ask</span>
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
