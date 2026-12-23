import { ArrowUpRight, Check, X } from 'lucide-react';
import type { DashboardOverview, InsightStatus, NavSection } from '../types.ts';
import { EngagementChart } from './EngagementChart.tsx';

const HERO_IMAGE = '/src/assets/images/classroom_hero_banner_1798001683925.jpg';

interface OverviewViewProps {
  overview: DashboardOverview | null;
  loading: boolean;
  onNavigate: (section: NavSection) => void;
  onInsightAction: (id: string, status: InsightStatus) => Promise<void>;
}

export function OverviewView({
  overview,
  loading,
  onNavigate,
  onInsightAction,
}: OverviewViewProps) {
  if (loading && !overview) {
    return (
      <div className="space-y-6">
        <div className="h-44 rounded-xl bg-neutral-200/70 dark:bg-neutral-800/60 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-24 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 animate-pulse"
            />
          ))}
        </div>
        <div className="h-72 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 animate-pulse" />
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-10 text-center">
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Unable to load dashboard overview from the ClassPulse API.
        </p>
      </div>
    );
  }

  const { kpis, latestSession, recentTelemetry, courseComparisons, topInsights } = overview;

  return (
    <div className="space-y-8">
      {/* Compact editorial hero banner */}
      <section className="relative overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-900">
        <img
          src={HERO_IMAGE}
          alt="Modern minimalist university lecture hall bathed in daylight"
          referrerPolicy="no-referrer"
          className="h-52 w-full object-cover opacity-80 sm:h-56"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-neutral-950/90 via-neutral-950/65 to-neutral-950/20" />
        <div className="absolute inset-0 flex flex-col justify-end p-6 sm:p-8">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-wide text-teal-300">
              Privacy-Preserving Multimodal Intelligence
            </p>
            <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl text-balance">
              Classroom telemetry and attendance via clean REST APIs
            </h2>
            <p className="mt-2 text-sm text-neutral-200/90 max-w-xl">
              Zero raw video or audio ever leaves RAM. Analyze anonymized seat check-ins, engagement waves, and Gemini-powered teaching insights.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('monitor')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-500 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Live Monitor
                <ArrowUpRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('agents')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-4 py-2 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/20 whitespace-nowrap shrink-0 cursor-pointer"
              >
                View API Code &amp; Copilot
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Single-row 4 KPI summary strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: 'Attendance Rate',
            value: `${kpis.attendanceRate}%`,
            meta: `${kpis.totalStudents} anonymous tokens`,
          },
          {
            label: 'Engagement Index',
            value: `${kpis.avgEngagement}%`,
            meta: `${kpis.totalSessions} tracked sessions`,
          },
          {
            label: 'Privacy Compliance',
            value: `${kpis.privacyCompliance}%`,
            meta: '0 bytes raw media stored',
          },
          {
            label: 'Active AI Insights',
            value: `${kpis.activeInsights}`,
            meta: 'Ready for instructor review',
          },
        ].map((metric) => (
          <div
            key={metric.label}
            className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-5 py-4"
          >
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              {metric.label}
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-50 tabular-nums">
              {metric.value}
            </p>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              {metric.meta}
            </p>
          </div>
        ))}
      </section>

      {/* Primary timeline + course benchmarks */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-semibold text-neutral-900 dark:text-neutral-50">
                Latest Session Engagement
              </h3>
              {latestSession && (
                <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                  {latestSession.courseCode} · {latestSession.title} · {latestSession.date}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Full Analytics
            </button>
          </div>
          <EngagementChart frames={recentTelemetry} />
        </div>

        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6">
          <h3 className="font-display text-lg font-semibold text-neutral-900 dark:text-neutral-50">
            Course Benchmarks
          </h3>
          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
            Actual engagement vs target index
          </p>

          <div className="mt-6 space-y-5">
            {courseComparisons.map((course) => {
              const delta = course.actualEngagement - course.targetEngagement;
              const meetsTarget = delta >= 0;
              return (
                <div key={course.courseId}>
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100 truncate">
                        {course.code} · {course.title}
                      </p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        Attendance {course.attendanceRate}% · {course.sessionsCount} sessions
                      </p>
                    </div>
                    <span className="font-mono text-sm font-semibold tabular-nums text-neutral-900 dark:text-neutral-100 shrink-0">
                      {course.actualEngagement}%
                    </span>
                  </div>
                  <div className="relative mt-2 h-2 w-full rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        meetsTarget
                          ? 'bg-teal-600 dark:bg-teal-400'
                          : 'bg-amber-500 dark:bg-amber-400'
                      }`}
                      style={{ width: `${Math.min(100, course.actualEngagement)}%` }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-neutral-900/70 dark:bg-white/70"
                      style={{ left: `${course.targetEngagement}%` }}
                      title={`Target ${course.targetEngagement}%`}
                    />
                  </div>
                  <p className="mt-1 text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                    {meetsTarget ? `+${delta} pts above target` : `${delta} pts vs target`} ({course.targetEngagement}%)
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Actionable AI Reasoning Feed */}
      <section className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 px-6 py-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-neutral-900 dark:text-neutral-50">
              Actionable Reasoning Feed
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Outputs from the four cooperative classroom agents
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('agents')}
            className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Re-run with Gemini
          </button>
        </div>

        <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {topInsights.length === 0 && (
            <div className="px-6 py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
              No insights recorded yet. Run an analysis from Analytics or AI Agents.
            </div>
          )}
          {topInsights.map((insight) => (
            <div
              key={insight.id}
              className="flex flex-col gap-3 px-6 py-4 md:flex-row md:items-start md:justify-between"
            >
              <div className="max-w-3xl space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                  <span className="font-medium text-neutral-700 dark:text-neutral-300">
                    {insight.agent}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{insight.courseCode}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{insight.metricContext}</span>
                  {insight.status !== 'active' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className={insight.status === 'applied' ? 'text-teal-700 dark:text-teal-400 font-medium' : 'text-neutral-400'}>
                        {insight.status === 'applied' ? 'Applied' : 'Dismissed'}
                      </span>
                    </>
                  )}
                </div>
                <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  {insight.title}
                </p>
                <p className="text-sm text-neutral-600 dark:text-neutral-400">
                  {insight.summary}{' '}
                  <span className="text-neutral-800 dark:text-neutral-200">
                    Next step: {insight.recommendation}
                  </span>
                </p>
              </div>

              {insight.status === 'active' && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onInsightAction(insight.id, 'applied')}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-1.5 text-xs font-medium text-neutral-800 dark:text-neutral-100 hover:bg-neutral-50 dark:hover:bg-neutral-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                    Mark Applied
                  </button>
                  <button
                    type="button"
                    onClick={() => onInsightAction(insight.id, 'dismissed')}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                    Dismiss
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
