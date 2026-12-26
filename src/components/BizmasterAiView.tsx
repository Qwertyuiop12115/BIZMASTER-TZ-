import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  ArrowUp,
  BarChart3,
  Check,
  Copy,
  Eraser,
  Lightbulb,
  MessageSquare,
  Package,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  api,
  type AiConversationRecord,
  type AiMessageRecord,
} from '../lib/api';
import { useI18n } from '../lib/i18nContext';
import { AlertBanner, ConfirmModal } from './UiPrimitives';

const SUGGESTION_ICONS = [
  TrendingUp,
  Package,
  BarChart3,
  Wallet,
  Users,
  Lightbulb,
];

function renderInlineFormatting(text: string): ReactNode[] {
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g;
  const parts = text.split(tokenRegex);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#0B1F3A]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-slate-700">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] text-[#0B1F3A] tabular-nums"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function isTableRow(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.split('|').length >= 4;
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) return false;
  const cells = trimmed
    .slice(1, -1)
    .split('|')
    .map((c) => c.trim());
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function splitTableCells(line: string): string[] {
  return line
    .trim()
    .slice(1, -1)
    .split('|')
    .map((c) => c.trim());
}

function isNumericCell(value: string): boolean {
  const clean = value.replace(/\*\*/g, '').replace(/`/g, '').trim();
  return /^(TZS\s*)?-?[\d,]+(\.\d+)?%?(\s*(pcs|kg|g|l|litres|bottles|bags|boxes|units?))?$/i.test(
    clean,
  );
}

function FormattedAssistantText({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^[-*_]{3,}$/.test(line)) {
      blocks.push(<hr key={`hr-${i}`} className="my-3 border-slate-200" />);
      i += 1;
      continue;
    }

    // Markdown table
    if (isTableRow(line) && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headerCells = splitTableCells(line);
      const separatorCells = splitTableCells(lines[i + 1]);
      const alignments = separatorCells.map((cell) => {
        if (cell.endsWith(':') && !cell.startsWith(':')) return 'right';
        if (cell.startsWith(':') && cell.endsWith(':')) return 'center';
        return 'left';
      });
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && isTableRow(lines[i])) {
        bodyRows.push(splitTableCells(lines[i]));
        i += 1;
      }

      blocks.push(
        <div
          key={`tbl-${i}`}
          className="my-3 overflow-x-auto rounded-xl border border-slate-200 bg-white"
        >
          <table className="w-full min-w-[320px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                {headerCells.map((cell, ci) => {
                  const colAlign =
                    alignments[ci] === 'right' ||
                    (alignments[ci] === 'left' &&
                      bodyRows.length > 0 &&
                      bodyRows.every((r) => isNumericCell(r[ci] ?? '')))
                      ? 'text-right'
                      : alignments[ci] === 'center'
                        ? 'text-center'
                        : 'text-left';
                  return (
                    <th
                      key={ci}
                      className={`whitespace-nowrap px-3.5 py-2.5 font-semibold text-[#0B1F3A] ${colAlign}`}
                    >
                      {renderInlineFormatting(cell)}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bodyRows.map((row, ri) => (
                <tr key={ri} className="transition-colors hover:bg-slate-50/70">
                  {headerCells.map((_, ci) => {
                    const cellText = row[ci] ?? '';
                    const numeric = isNumericCell(cellText);
                    const colAlign =
                      alignments[ci] === 'right' || numeric
                        ? 'text-right tabular-nums'
                        : alignments[ci] === 'center'
                          ? 'text-center'
                          : 'text-left';
                    return (
                      <td
                        key={ci}
                        className={`px-3.5 py-2.5 text-slate-700 ${colAlign} ${
                          numeric ? 'font-mono text-[12px] whitespace-nowrap' : ''
                        }`}
                      >
                        {renderInlineFormatting(cellText)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Highlight / key takeaway blockquote (no thick left border)
    if (line.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <div
          key={`qt-${i}`}
          className="my-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-3 text-[13px] leading-relaxed text-[#064e3b]"
        >
          {quoteLines.map((ql, qi) => (
            <p key={qi} className={qi > 0 ? 'mt-1' : ''}>
              {renderInlineFormatting(ql)}
            </p>
          ))}
        </div>,
      );
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingClass =
        level === 1
          ? 'mt-4 mb-1.5 font-display text-base font-bold text-[#0B1F3A]'
          : level === 2
            ? 'mt-3.5 mb-1 font-display text-[15px] font-bold text-[#0B1F3A]'
            : 'mt-3 mb-1 font-display text-[14px] font-semibold text-[#0B1F3A]';
      blocks.push(
        <h3 key={`h-${i}`} className={headingClass}>
          {renderInlineFormatting(headingMatch[2].replace(/^#+\s*/, ''))}
        </h3>,
      );
      i += 1;
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+(.+)$/.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].trim().match(/^[-*•]\s+(.+)$/);
        if (!m) break;
        items.push(m[1]);
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-2 space-y-1.5 pl-5 text-slate-700 list-disc marker:text-[#047857]">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInlineFormatting(item)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+(.+)$/.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].trim().match(/^\d+[.)]\s+(.+)$/);
        if (!m) break;
        items.push(m[1]);
        i += 1;
      }
      blocks.push(
        <ol
          key={`ol-${i}`}
          className="my-2 space-y-1.5 pl-5 text-slate-700 list-decimal marker:font-semibold marker:text-[#047857]"
        >
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInlineFormatting(item)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    // Regular paragraph
    blocks.push(
      <p key={`p-${i}`} className="text-slate-700 leading-relaxed">
        {renderInlineFormatting(line)}
      </p>,
    );
    i += 1;
  }

  return <div className="space-y-1.5 text-[14px] leading-relaxed">{blocks}</div>;
}

function copyTextSafely(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => fallbackExecCopy(text));
  }
  return Promise.resolve(fallbackExecCopy(text));
}

function fallbackExecCopy(text: string): boolean {
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', 'true');
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function BizmasterAiView() {
  const { t, tr, formatDate } = useI18n();
  const { formatServerMessage } = useI18n();

  const [maxChars, setMaxChars] = useState(1200);
  const [conversations, setConversations] = useState<AiConversationRecord[]>([]);
  const [historyQuery, setHistoryQuery] = useState('');
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AiMessageRecord[]>([]);
  const [input, setInput] = useState('');

  const [loadingInit, setLoadingInit] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AiConversationRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const loadInitial = useCallback(async () => {
    setLoadingInit(true);
    setError(null);
    try {
      const [statusRes, convsRes] = await Promise.all([
        api.getAiStatus(),
        api.getAiConversations(),
      ]);
      setMaxChars(statusRes.maxMessageChars || 1200);
      setConversations(convsRes.conversations);
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.ai.loadError);
    } finally {
      setLoadingInit(false);
    }
  }, [formatServerMessage, t.ai.loadError]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  // Auto-resize composer textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(160, Math.max(56, el.scrollHeight))}px`;
  }, [input]);

  const filteredConversations = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => (c.title || '').toLowerCase().includes(q));
  }, [conversations, historyQuery]);

  const handleSelectConversation = async (convId: number) => {
    setActiveConvId(convId);
    setHistoryDrawerOpen(false);
    setLoadingMessages(true);
    setError(null);
    try {
      const res = await api.getAiConversation(convId);
      setMessages(res.messages);
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.ai.loadError);
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setInput('');
    setError(null);
    setHistoryDrawerOpen(false);
    textareaRef.current?.focus();
  };

  const handleCopy = async (msg: AiMessageRecord) => {
    const ok = await copyTextSafely(msg.content);
    if (!ok) return;
    setCopiedId(msg.id);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedId(null);
    }, 2000);
  };

  const handleClearConversation = async () => {
    if (messages.length === 0) {
      setClearModalOpen(false);
      return;
    }
    setClearing(true);
    setError(null);
    try {
      if (activeConvId !== null) {
        const res = await api.clearAiConversationMessages(activeConvId);
        setConversations((prev) =>
          prev.map((c) => (c.id === activeConvId ? res.conversation : c)),
        );
      }
      setMessages([]);
      setClearModalOpen(false);
      textareaRef.current?.focus();
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.ai.clearError);
    } finally {
      setClearing(false);
    }
  };

  const handleDeleteConversation = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteAiConversation(deleteTarget.id);
      setConversations((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      if (activeConvId === deleteTarget.id) {
        setActiveConvId(null);
        setMessages([]);
      }
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof Error ? formatServerMessage(err.message) : t.ai.deleteError);
    } finally {
      setDeleting(false);
    }
  };

  const submitMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    if (text.length > maxChars) return;

    setError(null);
    setSending(true);
    if (!textOverride) setInput('');

    const tempId = -Date.now();
    const optimisticUser: AiMessageRecord = {
      id: tempId,
      conversationId: activeConvId ?? 0,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await api.sendAiMessage({
        conversationId: activeConvId,
        message: text,
      });
      setActiveConvId(res.conversation.id);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        res.userMessage,
        res.assistantMessage,
      ]);
      setConversations((prev) => {
        const rest = prev.filter((c) => c.id !== res.conversation.id);
        return [res.conversation, ...rest];
      });
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      if (!textOverride) setInput(text);
      setError(err instanceof Error ? formatServerMessage(err.message) : t.ai.sendError);
    } finally {
      setSending(false);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitMessage();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitMessage();
    }
  };

  const formatTimeShort = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(undefined, {
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return '';
    }
  };

  const ConversationsPanel = (
    <div className="flex h-full flex-col bg-slate-50/80">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3.5">
        <span className="font-display text-sm font-semibold text-[#0B1F3A]">
          {t.ai.historyTitle}
        </span>
        <button
          type="button"
          onClick={() => setHistoryDrawerOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-[#0B1F3A] lg:hidden"
          aria-label={t.ai.closeHistory}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-2.5 p-3">
        <button
          type="button"
          onClick={handleNewChat}
          className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-[#047857] px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#065f46] whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          {t.ai.newChat}
        </button>

        {conversations.length > 0 && (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={historyQuery}
              onChange={(e) => setHistoryQuery(e.target.value)}
              placeholder={t.ai.searchHistoryPlaceholder}
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-[#0B1F3A] placeholder:text-slate-400 focus:border-[#047857] focus:outline-none focus:ring-2 focus:ring-[#047857]/15"
            />
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-3">
        {loadingInit ? (
          <div className="space-y-2 px-1">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-200/60" />
            ))}
          </div>
        ) : filteredConversations.length === 0 ? (
          <div className="px-3 py-10 text-center">
            <MessageSquare className="mx-auto h-5 w-5 text-slate-300" />
            <p className="mt-2 text-xs text-slate-500">
              {conversations.length > 0 && historyQuery.trim()
                ? t.ai.noMatchingConversations
                : t.ai.noConversations}
            </p>
          </div>
        ) : (
          <ul className="space-y-1">
            {filteredConversations.map((conv) => {
              const isActive = conv.id === activeConvId;
              return (
                <li key={conv.id} className="group flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleSelectConversation(conv.id)}
                    className={`min-w-0 flex-1 rounded-xl px-3 py-2.5 text-left transition-colors ${
                      isActive
                        ? 'bg-white text-[#0B1F3A] ring-1 ring-slate-200'
                        : 'text-slate-700 hover:bg-slate-200/50'
                    }`}
                  >
                    <p
                      className={`truncate text-[13px] ${
                        isActive ? 'font-semibold text-[#0B1F3A]' : 'font-medium'
                      }`}
                    >
                      {conv.title || t.ai.untitledChat}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                      {formatDate(conv.updatedAt)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(conv)}
                    className="shrink-0 rounded-lg p-1.5 text-slate-400 opacity-70 transition-colors hover:bg-red-50 hover:text-red-700 hover:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
                    aria-label={tr(t.ai.deleteConvAria, { title: conv.title })}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Clean Workspace Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
            {t.ai.title}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-[13px]">{t.ai.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setHistoryDrawerOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 lg:hidden"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            {t.ai.openHistory}
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              disabled={sending}
              onClick={() => setClearModalOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Eraser className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.ai.clearChat}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleNewChat}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#047857] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#065f46] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.ai.newChat}
          </button>
        </div>
      </div>

      {error && (
        <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />
      )}

      {/* Main Chat Container */}
      <div className="flex h-[calc(100vh-12.5rem)] min-h-[540px] max-h-[860px] overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {/* Desktop History Sidebar */}
        <aside className="hidden w-[264px] shrink-0 border-r border-slate-200 lg:block xl:w-[280px]">
          {ConversationsPanel}
        </aside>

        {/* Mobile / Tablet History Drawer */}
        {historyDrawerOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
            <div
              className="fixed inset-0 bg-[#061325]/60 backdrop-blur-[1px]"
              onClick={() => setHistoryDrawerOpen(false)}
            />
            <aside className="relative z-10 h-full w-72 max-w-[85vw] bg-white shadow-xl">
              {ConversationsPanel}
            </aside>
          </div>
        )}

        {/* Chat Stream + Composer */}
        <div className="flex min-w-0 flex-1 flex-col bg-white">
          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
            {loadingMessages ? (
              <div className="mx-auto max-w-3xl space-y-5">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className={`h-16 animate-pulse rounded-2xl ${
                      idx % 2 === 0 ? 'ml-auto w-3/5 bg-slate-200/80' : 'w-4/5 bg-slate-100'
                    }`}
                  />
                ))}
              </div>
            ) : messages.length === 0 ? (
              <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center py-4">
                <div className="ai-fade-up flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0B1F3A] text-emerald-400">
                  <Sparkles className="h-7 w-7" />
                </div>

                <h2 className="ai-fade-up mt-5 text-center font-display text-2xl font-bold tracking-tight text-[#0B1F3A] text-balance sm:text-3xl">
                  {t.ai.welcomeTitle}
                </h2>
                <p className="ai-fade-up mt-1.5 text-center text-base font-medium text-[#047857]">
                  {t.ai.welcomeSubtitle}
                </p>
                <p className="ai-fade-up mt-3 max-w-xl text-center text-sm leading-relaxed text-slate-600">
                  {t.ai.welcomeDesc}
                </p>

                <div className="ai-fade-up mt-8 w-full">
                  <p className="mb-3 text-center text-xs font-medium text-slate-500">
                    {t.ai.suggestionsLabel}
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {t.ai.suggestions.map((prompt, idx) => {
                      const Icon = SUGGESTION_ICONS[idx % SUGGESTION_ICONS.length];
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={sending}
                          onClick={() => void submitMessage(prompt)}
                          className="group flex min-h-[82px] flex-col items-start justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-[#047857] hover:bg-emerald-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#047857]/30 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-[#047857] ring-1 ring-slate-200/80 transition-colors group-hover:bg-[#047857] group-hover:text-white group-hover:ring-[#047857]">
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="mt-3 text-[13px] font-semibold leading-snug text-[#0B1F3A]">
                            {prompt}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-6">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const isCopied = copiedId === msg.id;

                  if (isUser) {
                    return (
                      <div key={msg.id} className="ai-fade-up flex justify-end">
                        <div className="max-w-[88%] sm:max-w-[78%]">
                          <div className="rounded-2xl rounded-br-sm bg-[#0B1F3A] px-4 py-3 text-white">
                            <p className="whitespace-pre-wrap text-[14px] leading-relaxed">
                              {msg.content}
                            </p>
                          </div>
                          <div className="mt-1 flex items-center justify-end gap-2 px-1 text-[11px] text-slate-400">
                            <span>{t.ai.youLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{formatTimeShort(msg.createdAt)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={msg.id} className="ai-fade-up flex items-start gap-3">
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0B1F3A] text-emerald-400">
                        <Sparkles className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="rounded-2xl rounded-tl-sm border border-slate-200 bg-slate-50/70 px-4 py-3.5 sm:px-5 sm:py-4">
                          <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-slate-200/70 pb-2">
                            <div className="flex items-center gap-2 text-xs">
                              <span className="font-display font-semibold text-[#0B1F3A]">
                                {t.ai.assistantLabel}
                              </span>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              <span className="text-slate-400 tabular-nums">
                                {formatTimeShort(msg.createdAt)}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleCopy(msg)}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-white hover:text-[#0B1F3A] whitespace-nowrap"
                              aria-label={isCopied ? t.ai.copiedBtn : t.ai.copyBtn}
                            >
                              {isCopied ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-[#047857]" />
                                  <span className="text-[#047857]">{t.ai.copiedBtn}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>{t.ai.copyBtn}</span>
                                </>
                              )}
                            </button>
                          </div>

                          <FormattedAssistantText content={msg.content} />
                        </div>
                      </div>
                    </div>
                  );
                })}

                {sending && (
                  <div className="ai-fade-up flex items-start gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0B1F3A] text-emerald-400">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div className="rounded-2xl rounded-tl-sm border border-slate-200 bg-slate-50/70 px-4 py-3.5">
                      <div className="flex items-center gap-2.5 text-xs font-medium text-slate-600">
                        <span className="inline-flex items-center gap-1" aria-hidden="true">
                          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#047857] [animation-delay:0ms]" />
                          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#047857] [animation-delay:140ms]" />
                          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#047857] [animation-delay:280ms]" />
                        </span>
                        <span>{t.ai.thinking}</span>
                      </div>
                    </div>
                  </div>
                )}

                <div ref={bottomRef} />
              </div>
            )}
          </div>

          {/* Elevated Composer */}
          <form
            onSubmit={handleFormSubmit}
            className="border-t border-slate-200 bg-white px-4 py-3.5 sm:px-6 lg:px-8"
          >
            <div className="mx-auto max-w-3xl">
              <div className="flex items-end gap-2 rounded-2xl border border-slate-300 bg-white p-2 transition-colors focus-within:border-[#047857] focus-within:ring-2 focus-within:ring-[#047857]/15">
                <textarea
                  ref={textareaRef}
                  rows={2}
                  value={input}
                  maxLength={maxChars}
                  disabled={sending}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={t.ai.inputPlaceholder}
                  className="max-h-40 min-h-[56px] flex-1 resize-none bg-transparent px-2.5 py-2 text-[14px] leading-relaxed text-[#0B1F3A] placeholder:text-slate-400 focus:outline-none disabled:text-slate-500"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#047857] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#065f46] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap"
                  aria-label={t.ai.sendBtn}
                >
                  <ArrowUp className="h-4 w-4" />
                  <span className="hidden sm:inline">{t.ai.sendBtn}</span>
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-400">
                <span className="truncate">{t.ai.disclaimer}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="hidden md:inline">{t.ai.inputHint}</span>
                  <span className="hidden md:inline" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono tabular-nums">
                    {tr(t.ai.charsCount, { count: input.length, max: maxChars })}
                  </span>
                </div>
              </div>
            </div>
          </form>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={t.ai.deleteConvTitle}
        message={tr(t.ai.deleteConvMessage, { title: deleteTarget?.title ?? '' })}
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDeleteConversation()}
      />

      <ConfirmModal
        open={clearModalOpen}
        title={t.ai.clearChatTitle}
        message={t.ai.clearChatMessage}
        confirmLabel={t.ai.clearChatConfirm}
        busy={clearing}
        onCancel={() => setClearModalOpen(false)}
        onConfirm={() => void handleClearConversation()}
      />
    </div>
  );
}
