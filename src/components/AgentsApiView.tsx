import { Check, Code2, Copy, Loader2, RefreshCw, Send } from 'lucide-react';
import { useState } from 'react';
import { api } from '../lib/api.ts';
import type { AgentName, Insight, SessionRecord } from '../types.ts';

interface AgentsApiViewProps {
  sessions: SessionRecord[];
  insights: Insight[];
  onRefreshAll: () => Promise<void>;
}

const AGENTS: Array<{ name: AgentName; role: string }> = [
  { name: 'Vision Signal Agent', role: 'Monitors spatial zone gaps, motion energy dips, and seating balance.' },
  { name: 'Audio DSP Agent', role: 'Evaluates monologue ratio, Q&A acoustic bursts, RMS dB, and ZCR.' },
  { name: 'Attendance Agent', role: 'Tracks anonymous SHA-256 check-ins and late arrival clustering.' },
  { name: 'Pedagogical Advisor', role: 'Benchmarks engagement against targets and suggests pacing shifts.' },
];

const SIMPLE_HTML_SNIPPET = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>ClassPulse AI — Simple API Client</title>
</head>
<body style="font-family: system-ui; max-width: 720px; margin: 40px auto;">
  <h1>ClassPulse AI</h1>
  <div id="kpis">Loading overview...</div>
  <input id="q" placeholder="Ask about classroom engagement..." />
  <button onclick="askAgent()">Ask Copilot</button>
  <pre id="out"></pre>

  <script>
    const API = window.location.origin + '/api';

    async function loadOverview() {
      const res = await fetch(\`\${API}/dashboard/overview\`);
      const data = await res.json();
      document.getElementById('kpis').textContent =
        \`Attendance: \${data.kpis.attendanceRate}% | Engagement: \${data.kpis.avgEngagement}%\`;
    }

    async function askAgent() {
      const question = document.getElementById('q').value;
      const res = await fetch(\`\${API}/agent/ask\`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question })
      });
      const data = await res.json();
      document.getElementById('out').textContent = data.answer || data.error;
    }

    loadOverview();
  </script>
</body>
</html>`;

const ENDPOINTS = [
  { method: 'GET', path: '/api/health', desc: 'Server status and zero-media verification' },
  { method: 'GET', path: '/api/dashboard/overview', desc: 'KPIs, latest telemetry, course benchmarks, insights' },
  { method: 'GET / POST', path: '/api/courses', desc: 'List or add courses' },
  { method: 'GET / POST', path: '/api/students', desc: 'List or enroll anonymous SHA-256 tokens' },
  { method: 'POST', path: '/api/sessions/:id/telemetry', desc: 'Ingest redacted CV + Audio DSP scalar metrics' },
  { method: 'GET / POST', path: '/api/sessions/:id/attendance', desc: 'Read or update Present / Late / Absent status' },
  { method: 'POST', path: '/api/insights/analyze/:id', desc: 'Run 4 cooperative Gemini reasoning agents' },
  { method: 'POST', path: '/api/agent/ask', desc: 'Query Pedagogical Copilot grounded in live metrics' },
  { method: 'GET', path: '/api/export/session/:id', desc: 'Download privacy-safe session CSV' },
];

export function AgentsApiView({ sessions, insights, onRefreshAll }: AgentsApiViewProps) {
  const [tab, setTab] = useState<'copilot' | 'api'>('copilot');
  const [selectedSessionId, setSelectedSessionId] = useState(sessions[0]?.id ?? '');
  const [runningAnalysis, setRunningAnalysis] = useState(false);
  const [analysisMsg, setAnalysisMsg] = useState<string | null>(null);

  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([
    {
      role: 'assistant',
      text: 'Ask me about course engagement gaps, Q&A burst timing, attendance patterns, or ways to improve pacing. My answers are grounded strictly in your privacy-safe classroom metrics.',
    },
  ]);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleAsk = async (e: React.FormEvent, preset?: string) => {
    e.preventDefault();
    const prompt = (preset ?? question).trim();
    if (!prompt || asking) return;
    setError(null);
    setMessages((prev) => [...prev, { role: 'user', text: prompt }]);
    if (!preset) setQuestion('');
    setAsking(true);

    try {
      const { answer } = await api.askCopilot(prompt);
      setMessages((prev) => [...prev, { role: 'assistant', text: answer }]);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach the Gemini API.';
      setError(message);
    } finally {
      setAsking(false);
    }
  };

  const handleRunAgents = async () => {
    if (!selectedSessionId) return;
    setRunningAnalysis(true);
    setAnalysisMsg(null);
    setError(null);
    try {
      const result = await api.runAgentAnalysis(selectedSessionId);
      setAnalysisMsg(`Updated ${result.insights.length} agent insights for ${result.session.courseCode}.`);
      await onRefreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Multi-agent analysis failed.');
    } finally {
      setRunningAnalysis(false);
    }
  };

  const copySnippet = async () => {
    try {
      await navigator.clipboard.writeText(SIMPLE_HTML_SNIPPET);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-neutral-900 dark:text-neutral-50">
            AI Agents &amp; REST API Hub
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Four Gemini-powered pedagogical agents, live Q&amp;A copilot, and copyable starter website code.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-neutral-100 dark:bg-neutral-800 p-1">
          <button
            type="button"
            onClick={() => setTab('copilot')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'copilot'
                ? 'bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-50 shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            Agents &amp; Copilot
          </button>
          <button
            type="button"
            onClick={() => setTab('api')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'api'
                ? 'bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-50 shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            API Tools &amp; Simple Code
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {analysisMsg && (
        <div className="rounded-lg border border-teal-200 dark:border-teal-900 bg-teal-50 dark:bg-teal-950/40 px-4 py-3 text-sm text-teal-800 dark:text-teal-200">
          {analysisMsg}
        </div>
      )}

      {tab === 'copilot' ? (
        <div className="space-y-6">
          {/* 4 Agents Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {AGENTS.map((agent) => {
              const latest = insights.find((i) => i.agent === agent.name);
              return (
                <div
                  key={agent.name}
                  className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                      {agent.name}
                    </p>
                    <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                      {agent.role}
                    </p>
                  </div>
                  <div className="border-t border-neutral-100 dark:border-neutral-800 pt-2.5 text-xs text-neutral-600 dark:text-neutral-400">
                    {latest ? (
                      <span>
                        Latest: <span className="font-medium text-neutral-800 dark:text-neutral-200">{latest.courseCode}</span> · {latest.title}
                      </span>
                    ) : (
                      <span>Ready for analysis</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Run analysis toolbar */}
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 flex flex-wrap items-end justify-between gap-3">
            <label className="min-w-[260px] flex-1">
              <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                Target Session for Multi-Agent Reasoning
              </span>
              <select
                value={selectedSessionId}
                onChange={(e) => setSelectedSessionId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100"
              >
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.courseCode} · {s.date} · {s.title}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={runningAnalysis || !selectedSessionId}
              onClick={handleRunAgents}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-600 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {runningAnalysis ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              {runningAnalysis ? 'Running Agents...' : 'Run 4-Agent Analysis'}
            </button>
          </div>

          {/* Pedagogical Copilot Chat */}
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
            <div className="border-b border-neutral-200 dark:border-neutral-800 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold text-neutral-900 dark:text-neutral-50">
                  Pedagogical Copilot
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Grounded in live ClassPulse metrics via server-side Gemini API
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  'Which course needs pacing help?',
                  'How did Q&A affect engagement?',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={asking}
                    onClick={(e) => handleAsk(e, preset)}
                    className="rounded-lg border border-neutral-200 dark:border-neutral-700 px-2.5 py-1 text-xs text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-80 overflow-y-auto p-5 space-y-4">
              {messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-2xl rounded-xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-teal-700 text-white'
                        : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}
              {asking && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 px-4 py-2.5 text-sm text-neutral-600 dark:text-neutral-300">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Thinking...
                  </div>
                </div>
              )}
            </div>

            <form
              onSubmit={handleAsk}
              className="border-t border-neutral-200 dark:border-neutral-800 p-3 flex items-center gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about attendance, back-row engagement, or Q&A impact..."
                className="flex-1 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3.5 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <button
                type="submit"
                disabled={asking || !question.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-600 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="h-4 w-4" />
                Ask
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* REST Endpoints table */}
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
            <div className="border-b border-neutral-200 dark:border-neutral-800 px-5 py-4">
              <h3 className="font-display text-base font-semibold text-neutral-900 dark:text-neutral-50">
                Active REST API Endpoints
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Matching the ClassPulse-AI repository contract
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 text-xs font-medium text-neutral-500">
                  <tr>
                    <th className="px-5 py-2.5">Method</th>
                    <th className="px-5 py-2.5">Endpoint</th>
                    <th className="px-5 py-2.5">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {ENDPOINTS.map((ep) => (
                    <tr key={ep.path}>
                      <td className="px-5 py-2.5 font-mono text-xs font-semibold text-teal-700 dark:text-teal-400 whitespace-nowrap">
                        {ep.method}
                      </td>
                      <td className="px-5 py-2.5 font-mono text-xs text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                        {ep.path}
                      </td>
                      <td className="px-5 py-2.5 text-neutral-600 dark:text-neutral-400">
                        {ep.desc}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Simple Starter HTML/JS Code */}
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-950 text-neutral-100 overflow-hidden">
            <div className="flex items-center justify-between border-b border-neutral-800 px-5 py-3">
              <div>
                <p className="text-sm font-medium text-white">Simple Starter Website (HTML + Fetch API)</p>
                <p className="text-xs text-neutral-400">Minimal standalone client connecting to the ClassPulse API</p>
              </div>
              <button
                type="button"
                onClick={copySnippet}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-medium text-neutral-200 hover:bg-neutral-800 cursor-pointer whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-teal-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy Code'}
              </button>
            </div>
            <pre className="overflow-x-auto p-5 text-xs leading-relaxed font-mono text-neutral-200">
              <code>{SIMPLE_HTML_SNIPPET}</code>
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
