'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, FileText, MessageSquarePlus, SendHorizonal, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { streamMessage } from '@/lib/chat-stream';
import { cn } from '@/lib/cn';
import type {
  ConversationDto,
  MessageDto,
  ProviderDto,
  ProviderId,
  SourceDto,
} from '@/lib/api-types';
import { Markdown } from '@/components/chat/markdown';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';

export function ChatView() {
  const [providers, setProviders] = useState<ProviderDto[]>([]);
  const [conversations, setConversations] = useState<ConversationDto[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageDto[]>([]);
  const [providerId, setProviderId] = useState('');
  const [model, setModel] = useState('');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [ready, setReady] = useState(false);

  const configured = providers.filter((p) => p.configured);
  const activeProvider = providers.find((p) => p.id === providerId);
  // Switchable mid-chat: only providers with a key, plus whatever the open
  // conversation currently uses (so its value still renders if its key was removed).
  const providerOptions = providers.filter((p) => p.configured || p.id === providerId);

  const loadConversations = useCallback(async () => {
    const { data } = await api.GET('/conversations');
    setConversations(data ?? []);
  }, []);

  useEffect(() => {
    void (async () => {
      const [{ data: provs }] = await Promise.all([api.GET('/providers'), loadConversations()]);
      const list = provs ?? [];
      setProviders(list);
      const firstConfigured = list.find((p) => p.configured);
      if (firstConfigured) {
        setProviderId(firstConfigured.id);
        setModel(firstConfigured.models[0]?.id ?? '');
      }
      setReady(true);
    })();
  }, [loadConversations]);

  const startNewChat = () => {
    setActiveId(null);
    setMessages([]);
    const firstConfigured = configured[0];
    if (firstConfigured) {
      setProviderId(firstConfigured.id);
      setModel(firstConfigured.models[0]?.id ?? '');
    }
  };

  const openConversation = async (conversation: ConversationDto) => {
    setActiveId(conversation.id);
    setProviderId(conversation.providerId);
    setModel(conversation.model);
    setMessages([]);
    const { data } = await api.GET('/conversations/{id}', {
      params: { path: { id: conversation.id } },
    });
    if (data) setMessages(data.messages);
  };

  const deleteConversation = async (id: string) => {
    const { error } = await api.DELETE('/conversations/{id}', { params: { path: { id } } });
    if (error) {
      toast.error('Could not delete conversation');
      return;
    }
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeId === id) startNewChat();
  };

  const send = async () => {
    const content = input.trim();
    if (!content || sending) return;
    if (!providerId || !model) {
      toast.error('Connect a provider in Settings first');
      return;
    }
    setInput('');
    setSending(true);

    let conversationId = activeId;
    if (!conversationId) {
      const { data, error } = await api.POST('/conversations', {
        body: { providerId: providerId as ProviderId, model },
      });
      if (error || !data) {
        toast.error('Could not start the conversation');
        setSending(false);
        return;
      }
      conversationId = data.id;
      setActiveId(data.id);
      setConversations((prev) => [data, ...prev]);
    }

    const stamp = Date.now();
    const userTempId = `pending-user-${stamp}`;
    const streamId = `streaming-${stamp}`;
    const optimisticUser: MessageDto = {
      id: userTempId,
      conversationId,
      role: 'user',
      content,
      retrievedChunkIds: [],
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      model: null,
      createdAt: new Date().toISOString(),
    };
    const placeholder: MessageDto = { ...optimisticUser, id: streamId, role: 'assistant', content: '' };
    setMessages((prev) => [...prev, optimisticUser, placeholder]);

    await streamMessage(
      conversationId,
      content,
      {
        onDelta: (delta) =>
          setMessages((prev) =>
            prev.map((m) => (m.id === streamId ? { ...m, content: m.content + delta } : m)),
          ),
        onDone: ({ userMessage, assistantMessage }) => {
          setMessages((prev) => [
            ...prev.filter((m) => m.id !== userTempId && m.id !== streamId),
            userMessage,
            assistantMessage,
          ]);
          setSending(false);
          void loadConversations();
        },
        onError: (message) => {
          setMessages((prev) => prev.filter((m) => m.id !== userTempId && m.id !== streamId));
          setInput(content);
          setSending(false);
          toast.error(message);
        },
      },
      { providerId: providerId as ProviderId, model },
    );
  };

  if (!ready) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  return (
    <div className="flex h-screen">
      <aside className="flex w-72 shrink-0 flex-col border-r border-border bg-surface">
        <div className="p-3">
          <Button className="w-full justify-start" onClick={startNewChat}>
            <MessageSquarePlus className="h-4 w-4" aria-hidden />
            New chat
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {conversations.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">No conversations yet</p>
          ) : (
            <ul className="space-y-1">
              {conversations.map((conversation) => (
                <li key={conversation.id}>
                  <ConversationRow
                    conversation={conversation}
                    active={conversation.id === activeId}
                    onOpen={() => openConversation(conversation)}
                    onDelete={() => deleteConversation(conversation.id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-border px-5 py-3">
          <div className="flex flex-1 items-center gap-2">
            <Select
              aria-label="Provider"
              className="max-w-[180px]"
              value={providerId}
              disabled={configured.length === 0}
              onChange={(event) => {
                setProviderId(event.target.value);
                const next = providers.find((p) => p.id === event.target.value);
                setModel(next?.models[0]?.id ?? '');
              }}
            >
              {providerOptions.map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Model"
              className="max-w-[220px]"
              value={model}
              disabled={!activeProvider}
              onChange={(event) => setModel(event.target.value)}
            >
              {activeProvider?.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </Select>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {configured.length === 0 ? (
            <NoProviders />
          ) : messages.length === 0 ? (
            <EmptyThread />
          ) : (
            <div className="mx-auto max-w-3xl space-y-5 px-5 py-6">
              {messages.map((message) => (
                <MessageBubble key={message.id} message={message} />
              ))}
            </div>
          )}
        </div>

        <Composer
          value={input}
          onChange={setInput}
          onSend={send}
          disabled={configured.length === 0}
          sending={sending}
        />
      </section>
    </div>
  );
}

function ConversationRow({
  conversation,
  active,
  onOpen,
  onDelete,
}: {
  conversation: ConversationDto;
  active: boolean;
  onOpen: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className={cn(
        'group flex items-center gap-1 rounded-md pr-1 transition-colors',
        active ? 'bg-muted' : 'hover:bg-muted/60',
      )}
    >
      <button
        onClick={onOpen}
        className="min-w-0 flex-1 cursor-pointer truncate px-3 py-2 text-left text-sm text-foreground"
        title={conversation.title}
      >
        {conversation.title}
      </button>
      <button
        onClick={onDelete}
        aria-label="Delete conversation"
        className="cursor-pointer rounded p-1.5 text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden />
      </button>
    </div>
  );
}

function MessageBubble({ message }: { message: MessageDto }) {
  const isUser = message.role === 'user';
  const isStreaming = !isUser && message.content === '';
  return (
    <div className={cn('flex', isUser ? 'justify-end' : 'justify-start')}>
      <div className={cn('max-w-[85%] space-y-1.5', isUser && 'items-end')}>
        <div
          className={cn(
            'rounded-2xl px-4 py-2.5 text-sm leading-relaxed',
            isUser
              ? 'whitespace-pre-wrap rounded-br-sm bg-primary text-primary-foreground'
              : 'rounded-bl-sm bg-muted text-foreground',
          )}
        >
          {isUser ? (
            message.content
          ) : isStreaming ? (
            <TypingDots />
          ) : (
            <Markdown>{message.content}</Markdown>
          )}
        </div>
        {!isUser && (message.retrievedChunkIds.length > 0 || message.usage.totalTokens > 0) && (
          <div className="space-y-1.5 px-1">
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              {message.retrievedChunkIds.length > 0 && <MessageSources ids={message.retrievedChunkIds} />}
              {message.usage.totalTokens > 0 && (
                <span>{message.usage.totalTokens.toLocaleString()} tokens</span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function MessageSources({ ids }: { ids: string[] }) {
  const [open, setOpen] = useState(false);
  const [sources, setSources] = useState<SourceDto[] | null>(null);

  const toggle = async () => {
    if (!open && !sources) {
      const { data } = await api.POST('/chunks/resolve', { body: { ids } });
      setSources(data ?? []);
    }
    setOpen((value) => !value);
  };

  return (
    <div>
      <button
        onClick={toggle}
        className="inline-flex cursor-pointer items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        <FileText className="h-3 w-3" aria-hidden />
        {ids.length} source{ids.length === 1 ? '' : 's'}
        <ChevronDown
          className={cn('h-3 w-3 transition-transform', open && 'rotate-180')}
          aria-hidden
        />
      </button>
      {open && sources && sources.length > 0 && (
        <ul className="mt-1.5 space-y-1.5">
          {sources.map((source, index) => (
            <li key={source.id}>
              <Link
                href={`/documents/${source.documentId}`}
                className="block rounded-md border border-border bg-card p-2 transition-colors hover:bg-muted"
              >
                <span className="text-xs font-medium text-foreground">
                  [{index + 1}] {source.documentTitle}
                </span>
                <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{source.snippet}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TypingDots() {
  return (
    <span className="flex items-center gap-1 py-0.5">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  );
}

function Composer({
  value,
  onChange,
  onSend,
  disabled,
  sending,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled: boolean;
  sending: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  return (
    <div className="border-t border-border p-4">
      <div className="mx-auto flex max-w-3xl items-end gap-2">
        <textarea
          ref={ref}
          rows={1}
          value={value}
          disabled={disabled}
          placeholder={disabled ? 'Connect a provider in Settings to start' : 'Ask about your documents...'}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              onSend();
            }
          }}
          className={cn(
            'max-h-40 min-h-[44px] w-full resize-none rounded-xl border border-input bg-card px-4 py-3 text-sm text-foreground',
            'placeholder:text-muted-foreground',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-surface',
            'disabled:cursor-not-allowed disabled:opacity-50',
          )}
        />
        <Button
          size="icon"
          className="h-11 w-11 shrink-0 rounded-xl"
          onClick={onSend}
          loading={sending}
          disabled={disabled || !value.trim()}
          aria-label="Send message"
        >
          {!sending && <SendHorizonal className="h-4 w-4" aria-hidden />}
        </Button>
      </div>
    </div>
  );
}

function EmptyThread() {
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 text-center">
      <h2 className="text-lg font-semibold">Ask your knowledge base</h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        Questions are answered using your documents, with sources cited inline.
      </p>
    </div>
  );
}

function NoProviders() {
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 text-center">
      <h2 className="text-lg font-semibold">No AI provider connected</h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        Add a provider API key to start chatting.
      </p>
      <Button asChild className="mt-4">
        <Link href="/settings">Go to Settings</Link>
      </Button>
    </div>
  );
}
