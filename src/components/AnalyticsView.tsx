import { Download, Loader2, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../lib/api.ts';
import type { SessionRecord, TelemetryFrame } from '../types.ts';
import { EngagementChart } from './EngagementChart.tsx';

interface AnalyticsViewProps {
  sessions: SessionRecord[];
  onRefreshAll: () => Promise<void>;
}

export function AnalyticsView({ sessions, onRefreshAll }: AnalyticsViewProps) {
  const [selectedId, setSelectedId] = useState(sessions[0]?.id ?? '');
  const [telemetry, setTelemetry] = useState<TelemetryFrame[]>([]);
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedId && sessions[0]?.id) {
      setSelectedId(sessions[0].id);
    }
  }, [sessions, selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getSessionDetail(selectedId)
      .then((res) => {
        if (!cancelled) setTelemetry(res.telemetry);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load session telemetry.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const handleRerunAnalysis = async () => {
    if (!selectedId) return;
    setAnalyzing(true);
    setStatusMsg(null);
    setError(null);
    try {
      const { insights } = await api.runAgentAnalysis(selectedId);
      setStatusMsg(`Generated ${insights.length} fresh insights via Gemini for this session.`);
      await onRefreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gemini agent analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const selectedSession = sessions.find((s) => s.id === selectedId) ?? null;

  const avgZone = (key: 'front' | 'middle' | 'back') =>
    telemetry.length > 0
      ? Math.round(telemetry.reduce((s, f) => s + f.zoneOccupancy[key], 0) / telemetry.length)
      : 0;

  const phases: Array<TelemetryFrame['phase']> = ['Intro', 'Core I', 'Core II', 'Wrap-Up'];
  const phaseStats = phases.map((phase) => {
    const bucket = telemetry.filter((t) => t.phase === phase);
    const eng = bucket.length
      ? Math.round(bucket.reduce((s, f) => s + f.engagement, 0) / bucket.length)
      : 0;
    const spk = bucket.length
      ? Math.round(bucket.reduce((s, f) => s + f.speakingRatio, 0) / bucket.length)
      : 0;
    return { phase, count: bucket.length, eng, spk };
  });

  const avgDb = telemetry.length
    ? (telemetry.reduce((s, f) => s + f.rmsDb, 0) / telemetry.length).toFixed(1)
    : '0.0';
  const avgZcr = telemetry.length
    ? (telemetry.reduce((s, f) => s + f.zcr, 0) / telemetry.length).toFixed(3)
    : '0.000';
  const peakMotion = telemetry.length
    ? Math.max(...telemetry.map((f) => f.motionEnergy))
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-neutral-900 dark:text-neutral-50">
            Engagement Analytics
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Multi-series timeline, k-anonymized spatial zones, lesson phases, and audio dynamics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={analyzing || !selectedId}
            onClick={handleRerunAnalysis}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-600 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            {analyzing ? 'Analyzing...' : 'Re-run AI Analysis'}
          </button>
          {selectedId && (
            <a
              href={`/api/export/session/${encodeURIComponent(selectedId)}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3.5 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-100 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Export Session CSV
            </a>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-teal-200 dark:border-teal-900 bg-teal-50 dark:bg-teal-950/40 px-4 py-3 text-sm text-teal-800 dark:text-teal-200">
          {statusMsg}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 flex flex-wrap items-center justify-between gap-4">
        <label className="min-w-[260px] flex-1">
          <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">Select Session</span>
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.courseCode} · {s.date} · {s.title}
              </option>
            ))}
          </select>
        </label>

        {selectedSession && (
          <div className="flex flex-wrap items-center gap-6 text-xs font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
            <div>
              <span className="block text-[11px] font-sans text-neutral-400">Engagement</span>
              <span className="text-base font-semibold text-neutral-900 dark:text-neutral-50">
                {selectedSession.avgEngagement}%
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-sans text-neutral-400">Attention</span>
              <span className="text-base font-semibold text-neutral-900 dark:text-neutral-50">
                {selectedSession.avgAttention}%
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-sans text-neutral-400">Q&amp;A Bursts</span>
              <span className="text-base font-semibold text-neutral-900 dark:text-neutral-50">
                {selectedSession.qaBurstsCount}
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-sans text-neutral-400">Attendance</span>
              <span className="text-base font-semibold text-neutral-900 dark:text-neutral-50">
                {selectedSession.attendanceRate}%
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Synchronized Timeline */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6">
        <h3 className="font-display text-lg font-semibold text-neutral-900 dark:text-neutral-50 mb-4">
          Synchronized Multi-Series Timeline
        </h3>
        {loading ? (
          <div className="h-60 rounded-lg bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
        ) : (
          <EngagementChart frames={telemetry} height={270} />
        )}
      </div>

      {/* Spatial Zones + Phase Breakdown + Audio Profile */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6">
          <h3 className="font-display text-base font-semibold text-neutral-900 dark:text-neutral-50">
            Spatial Zone Engagement
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            k-anonymity smoothed occupancy
          </p>
          <div className="mt-5 space-y-3">
            {([
              { name: 'Front Rows', val: avgZone('front') },
              { name: 'Middle Rows', val: avgZone('middle') },
              { name: 'Back Rows', val: avgZone('back') },
            ] as const).map((zone) => {
              const intensity = Math.max(0.14, (zone.val / 100) * 0.85);
              return (
                <div
                  key={zone.name}
                  className="rounded-lg border border-neutral-200 dark:border-neutral-800 p-4 flex items-center justify-between"
                  style={{
                    backgroundColor: `rgba(15, 118, 110, ${(intensity * 0.22).toFixed(2)})`,
                  }}
                >
                  <span className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                    {zone.name}
                  </span>
                  <span className="font-mono text-lg font-semibold tabular-nums text-neutral-900 dark:text-neutral-50">
                    {zone.val}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6">
          <h3 className="font-display text-base font-semibold text-neutral-900 dark:text-neutral-50">
            Session Phase Breakdown
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Average engagement &amp; speaking ratio
          </p>
          <div className="mt-5 space-y-4">
            {phaseStats.map((ps) => (
              <div key={ps.phase}>
                <div className="flex items-baseline justify-between text-xs mb-1">
                  <span className="font-medium text-neutral-800 dark:text-neutral-200">{ps.phase}</span>
                  <span className="font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                    Eng {ps.eng}% · Spk {ps.spk}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-teal-600 dark:bg-teal-400"
                    style={{ width: `${ps.eng}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6">
          <h3 className="font-display text-base font-semibold text-neutral-900 dark:text-neutral-50">
            Audio DSP Profile
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Aggregated scalar acoustic metrics
          </p>
          <dl className="mt-5 divide-y divide-neutral-200 dark:divide-neutral-800 text-sm">
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-neutral-600 dark:text-neutral-400">Average RMS Level</dt>
              <dd className="font-mono font-semibold tabular-nums text-neutral-900 dark:text-neutral-50">
                {avgDb} dB
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-neutral-600 dark:text-neutral-400">Zero-Crossing Rate</dt>
              <dd className="font-mono font-semibold tabular-nums text-neutral-900 dark:text-neutral-50">
                {avgZcr}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-neutral-600 dark:text-neutral-400">Peak Motion Energy</dt>
              <dd className="font-mono font-semibold tabular-nums text-neutral-900 dark:text-neutral-50">
                {peakMotion}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-neutral-600 dark:text-neutral-400">Telemetry Samples</dt>
              <dd className="font-mono font-semibold tabular-nums text-neutral-900 dark:text-neutral-50">
                {telemetry.length}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
