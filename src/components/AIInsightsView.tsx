import {
  CheckCircle2,
  Eye,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { classPulseApi } from '../services/apiClient.ts';
import type { TeachingInsight } from '../types/classpulse.ts';

interface AIInsightsViewProps {
  insights: TeachingInsight[];
  offlineModeStrict: boolean;
  isServerConnected: boolean;
  geminiConfigured: boolean;
  onAcknowledge: (id: string) => void;
  onDismiss: (id: string) => void;
  onRestoreAll: () => void;
  onGeminiInsightsGenerated: (items: TeachingInsight[]) => void;
}

const CATEGORIES: Array<'All' | TeachingInsight['category']> = [
  'All',
  'Session Summary',
  'Participation Trend',
  'Attendance',
  'Interaction Suggestion',
  'Teacher Recommendation',
];

export function AIInsightsView({
  insights,
  offlineModeStrict,
  isServerConnected,
  geminiConfigured,
  onAcknowledge,
  onDismiss,
  onRestoreAll,
  onGeminiInsightsGenerated,
}: AIInsightsViewProps) {
  const [category, setCategory] = useState<'All' | TeachingInsight['category']>('All');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'gemini-ai' | 'local-rule'>('all');
  const [showDismissed, setShowDismissed] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [allowOnlineOnce, setAllowOnlineOnce] = useState(false);

  const [payloadPreview, setPayloadPreview] = useState<Record<string, unknown> | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [assistantAnswer, setAssistantAnswer] = useState<string | null>(null);

  const visibleInsights = useMemo(() => {
    return insights
      .filter((i) => (category === 'All' ? true : i.category === category))
      .filter((i) => {
        if (sourceFilter === 'all') return true;
        return (i.source ?? 'local-rule') === sourceFilter;
      })
      .filter((i) => (showDismissed ? true : i.status !== 'dismissed'));
  }, [insights, category, sourceFilter, showDismissed]);

  const dismissedCount = insights.filter((i) => i.status === 'dismissed').length;
  const activeCount = insights.filter((i) => i.status === 'active').length;
  const acknowledgedCount = insights.filter((i) => i.status === 'acknowledged').length;
  const geminiCount = insights.filter((i) => i.source === 'gemini-ai').length;

  const handlePreviewPayload = async () => {
    setAiError(null);
    if (!isServerConnected) {
      setAiError('Backend SQLite server is offline; preview unavailable.');
      return;
    }
    try {
      const res = await classPulseApi.getPayloadPreview();
      setPayloadPreview(res.sanitizedObject);
      setPreviewOpen((prev) => !prev);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to load payload preview.');
    }
  };

  const handleGenerateGemini = async () => {
    setAiError(null);
    if (!isServerConnected) {
      setAiError('Currently operating in offline browser mode. Connect to the local server for Gemini AI generation.');
      return;
    }
    if (offlineModeStrict && !allowOnlineOnce) {
      setAiError(
        'Strict Offline Mode is active. Check "Allow one-time anonymized Gemini request" below or disable Strict Offline Mode in Privacy Settings.'
      );
      return;
    }
    setGenerating(true);
    try {
      const res = await classPulseApi.generateGeminiInsights(allowOnlineOnce);
      onGeminiInsightsGenerated(res.insights);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to generate Gemini insights.');
    } finally {
      setGenerating(false);
    }
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q) return;
    setAiError(null);
    if (!isServerConnected) {
      setAiError('Currently in offline mode. Reconnect to query the AI teaching assistant.');
      return;
    }
    if (offlineModeStrict && !allowOnlineOnce) {
      setAiError(
        'Strict Offline Mode is active. Check "Allow one-time anonymized Gemini request" above to ask Gemini.'
      );
      return;
    }
    setAsking(true);
    try {
      const res = await classPulseApi.askGeminiAssistant(q, allowOnlineOnce);
      setAssistantAnswer(res.answer);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach AI assistant.');
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="space-y-6 animate-view-in">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-[#6D5BD0] mb-1">
            Dual Engine · Local Rules &amp; Privacy-Sanitized Gemini AI
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1B33]">
            AI Teaching Insights
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Actionable classroom summaries, participation trends, and interaction recommendations computed from aggregate metrics only.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePreviewPayload}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-[#0F1B33] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Eye className="h-4 w-4 text-slate-500" />
            {previewOpen ? 'Hide Payload' : 'Inspect Safe Payload'}
          </button>
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateGemini}
            className="inline-flex items-center gap-2 rounded-lg bg-[#6D5BD0] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5B48C4] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            {generating ? 'Generating Insights...' : 'Generate Gemini Insights'}
          </button>
          {(dismissedCount > 0 || acknowledgedCount > 0) && (
            <button
              type="button"
              onClick={onRestoreAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#0F1B33] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Privacy Gate & Educator Q&A Panel */}
      <section className="rounded-xl border border-[#D8D1F8] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#5B48C4]">
            <ShieldCheck className="h-4 w-4" />
            <span>
              Zero PII Sent · Only anonymized attendance rates and session summaries leave local SQLite
            </span>
          </div>
          <span className="text-xs font-mono text-slate-500">
            {geminiConfigured ? 'Gemini Ready' : 'Key not set (Local rules active)'}
          </span>
        </div>

        {offlineModeStrict && (
          <label className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 cursor-pointer">
            <input
              type="checkbox"
              checked={allowOnlineOnce}
              onChange={(e) => setAllowOnlineOnce(e.target.checked)}
              className="h-4 w-4 rounded border-amber-400 text-[#6D5BD0] focus:ring-[#6D5BD0]"
            />
            <span>
              <strong>Strict Offline Mode is ON.</strong> Allow one-time anonymized aggregate request to Gemini AI for this view.
            </span>
          </label>
        )}

        {previewOpen && payloadPreview && (
          <pre className="rounded-lg bg-[#0F1B33] text-slate-100 p-4 text-[11px] font-mono overflow-x-auto max-h-56">
            {JSON.stringify(payloadPreview, null, 2)}
          </pre>
        )}

        <form onSubmit={handleAsk} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask ClassPulse AI: e.g., How can I improve discussion balance in Section B?"
            className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#0F1B33] focus:border-[#6D5BD0] focus:outline-none focus:ring-2 focus:ring-[#6D5BD0]/20"
          />
          <button
            type="submit"
            disabled={asking || !question.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F1B33] px-4 py-2 text-xs font-semibold text-white hover:bg-[#172747] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Send className="h-3.5 w-3.5" />
            {asking ? 'Thinking...' : 'Ask AI'}
          </button>
        </form>

        {aiError && (
          <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {aiError}
          </p>
        )}

        {assistantAnswer && (
          <div className="rounded-lg border border-[#D8D1F8] bg-[#F5F3FE] p-4 space-y-1.5">
            <p className="text-xs font-semibold text-[#5B48C4]">
              ClassPulse AI Response (Grounded in Anonymized Aggregates)
            </p>
            <p className="text-sm text-[#0F1B33] leading-relaxed whitespace-pre-line">
              {assistantAnswer}
            </p>
          </div>
        )}
      </section>

      {/* Summary Counts */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
        <div className="flex flex-wrap items-center gap-6 text-sm">
          <div>
            <span className="text-xs text-slate-500 block">Open Insights</span>
            <span className="font-mono text-lg font-semibold text-[#0F1B33] tabular-nums">
              {activeCount}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Gemini AI</span>
            <span className="font-mono text-lg font-semibold text-[#6D5BD0] tabular-nums">
              {geminiCount}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Acknowledged</span>
            <span className="font-mono text-lg font-semibold text-emerald-700 tabular-nums">
              {acknowledgedCount}
            </span>
          </div>
          <div>
            <span className="text-xs text-slate-500 block">Dismissed</span>
            <span className="font-mono text-lg font-semibold text-slate-500 tabular-nums">
              {dismissedCount}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100">
            {(
              [
                { id: 'all', label: 'All Sources' },
                { id: 'gemini-ai', label: 'Gemini AI' },
                { id: 'local-rule', label: 'Local Rules' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSourceFilter(opt.id)}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors ${
                  sourceFilter === opt.id
                    ? 'bg-white text-[#0F1B33] shadow-xs'
                    : 'text-slate-600 hover:text-[#0F1B33]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showDismissed}
              onChange={(e) => setShowDismissed(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#6D5BD0] focus:ring-[#6D5BD0]"
            />
            Show dismissed
          </label>
        </div>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-1.5">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              category === cat
                ? 'bg-[#0F1B33] border-[#0F1B33] text-white'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-[#0F1B33]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Insights List */}
      <div className="grid grid-cols-1 gap-4">
        {visibleInsights.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            No insights match the selected filters.
          </div>
        ) : (
          visibleInsights.map((insight) => (
            <article
              key={insight.id}
              className={`rounded-xl border p-6 transition-colors ${
                insight.status === 'acknowledged'
                  ? 'border-emerald-200 bg-emerald-50/40'
                  : insight.status === 'dismissed'
                  ? 'border-slate-200 bg-slate-50 opacity-75'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-[#5B48C4] inline-flex items-center gap-1">
                      <Sparkles className="h-3.5 w-3.5" />
                      {insight.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={insight.source === 'gemini-ai' ? 'text-[#2563EB] font-medium' : 'text-slate-600'}>
                      {insight.source === 'gemini-ai' ? 'Gemini AI' : 'Local Rule Engine'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{insight.dataBasis}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        insight.priority === 'high'
                          ? 'text-red-700 font-medium'
                          : insight.priority === 'medium'
                          ? 'text-amber-700 font-medium'
                          : 'text-slate-600'
                      }
                    >
                      {insight.priority === 'high'
                        ? 'High priority'
                        : insight.priority === 'medium'
                        ? 'Medium priority'
                        : 'Informational'}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#0F1B33]">
                    {insight.title}
                  </h3>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {insight.status !== 'acknowledged' && (
                    <button
                      type="button"
                      onClick={() => onAcknowledge(insight.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Acknowledge
                    </button>
                  )}
                  {insight.status !== 'dismissed' && (
                    <button
                      type="button"
                      onClick={() => onDismiss(insight.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Dismiss
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
                <div>
                  <p className="text-xs font-semibold text-slate-500 mb-1">Observation</p>
                  <p className="text-sm text-slate-700 leading-relaxed">{insight.explanation}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#5B48C4] mb-1">
                    Recommended Action for Teachers
                  </p>
                  <p className="text-sm text-[#0F1B33] leading-relaxed">{insight.recommendation}</p>
                </div>
              </div>

              <p className="mt-4 text-xs text-slate-500 font-mono">
                Evidence: {insight.evidence}
              </p>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
