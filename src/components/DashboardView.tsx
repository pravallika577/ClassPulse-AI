import { ArrowRight, BarChart3, Calendar, CheckCircle2, Info, Users } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeOverallAttendance } from '../services/insightEngine.ts';
import type { AttendanceMap, NavRoute, SessionEngagement, StudentRecord, TeachingInsight } from '../types/classpulse.ts';

interface DashboardViewProps {
  students: StudentRecord[];
  attendance: AttendanceMap;
  sessions: SessionEngagement[];
  insights: TeachingInsight[];
  classLabel: string;
  onNavigate: (route: NavRoute) => void;
}

export function DashboardView({
  students,
  attendance,
  sessions,
  insights,
  classLabel,
  onNavigate,
}: DashboardViewProps) {
  const overall = computeOverallAttendance(students, attendance);
  const dates = Object.keys(attendance).sort();
  const weeklyDates = dates.slice(-7);

  const weeklyChartData = weeklyDates.map((date) => {
    const day = attendance[date] ?? {};
    let present = 0;
    let absent = 0;
    students.forEach((s) => {
      if (day[s.id] === 'present') present += 1;
      else if (day[s.id] === 'absent') absent += 1;
    });
    const total = present + absent;
    const rate = total > 0 ? Math.round((present / total) * 100) : 0;
    const shortLabel = new Date(date + 'T00:00:00').toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    return { date: shortLabel, present, absent, rate };
  });

  const participationData = [...sessions]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((s) => ({
      label: new Date(s.date + 'T00:00:00').toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      }),
      topic: s.topic,
      participation: s.participationIndex,
      audioActivity: s.audioActivityAvg,
    }));

  const avgEngagement =
    sessions.length > 0
      ? Math.round(sessions.reduce((sum, s) => sum + s.participationIndex, 0) / sessions.length)
      : 0;

  const activeInsights = insights.filter((i) => i.status === 'active').slice(0, 3);

  const sections = Array.from(new Set(students.map((s) => s.section))).sort();
  const latestDay = overall.latestDate ? attendance[overall.latestDate] ?? {} : {};
  const sectionBreakdown = sections.map((sec) => {
    const list = students.filter((s) => s.section === sec);
    const present = list.filter((s) => latestDay[s.id] === 'present').length;
    const absent = list.filter((s) => latestDay[s.id] === 'absent').length;
    const rate = present + absent > 0 ? Math.round((present / (present + absent)) * 100) : 0;
    return { section: sec, total: list.length, present, absent, rate };
  });

  const formattedLatestDate = overall.latestDate
    ? new Date(overall.latestDate + 'T00:00:00').toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'No records yet';

  return (
    <div className="space-y-6 animate-view-in">
      {/* Header Banner */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-[#6D5BD0] mb-1">
            {classLabel} · Offline Local Workspace
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1B33]">
            Classroom Dashboard
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Attendance summary for {formattedLatestDate} paired with simulated engagement demonstration data.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-[#0F1B33] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BarChart3 className="h-4 w-4 text-slate-500" />
            View Reports
          </button>
          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#6D5BD0] px-4 py-2 text-sm font-medium text-white hover:bg-[#5B48C4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Calendar className="h-4 w-4" />
            Mark Attendance
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <section aria-label="Key classroom metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Registered Students</span>
            <Users className="h-4 w-4 text-[#0F1B33]" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-[#0F1B33] tabular-nums">
            {students.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {sections.length} active section{sections.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Present (Latest)</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-[#0F1B33] tabular-nums">
            {overall.latestPresent}
          </p>
          <p className="mt-1 text-xs text-emerald-700 font-medium">
            Recorded on {overall.latestDate ?? '—'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Absent (Latest)</span>
            <Info className="h-4 w-4 text-red-700" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold text-[#0F1B33] tabular-nums">
            {overall.latestAbsent}
          </p>
          <p className="mt-1 text-xs text-red-700 font-medium">
            Follow-up eligible
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Attendance Rate</div>
          <p className="mt-3 font-mono text-3xl font-semibold text-[#0F1B33] tabular-nums">
            {overall.latestRate}%
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Cumulative avg: {overall.overallRate}%
          </p>
        </div>

        <div className="rounded-xl border border-[#D8D1F8] bg-[#F5F3FE] p-5 sm:col-span-2 xl:col-span-1">
          <div className="text-xs font-medium text-[#5B48C4]">Engagement Indicator</div>
          <p className="mt-3 font-mono text-3xl font-semibold text-[#0F1B33] tabular-nums">
            {avgEngagement}
            <span className="text-base font-normal text-slate-500"> / 100</span>
          </p>
          <p className="mt-1 text-xs text-[#5B48C4]">
            Demonstration data · Simulated
          </p>
        </div>
      </section>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Weekly Attendance Graph */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 mb-5">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0F1B33]">
                Weekly Attendance Graph
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Last {weeklyChartData.length} recorded class dates · Local storage records
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-600 shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#0F1B33]" /> Present
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#B9A8F2]" /> Absent
              </span>
            </div>
          </div>

          {weeklyChartData.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-500">
              No attendance records yet. Mark attendance to view trends.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 12, fill: '#475569' }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: '#475569' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F1B33',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#FFFFFF',
                      fontSize: '12px',
                    }}
                    itemStyle={{ color: '#FFFFFF' }}
                    labelStyle={{ color: '#D8D1F8', marginBottom: '4px' }}
                  />
                  <Bar dataKey="present" name="Present" fill="#0F1B33" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="absent" name="Absent" fill="#B9A8F2" radius={[4, 4, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Classroom Participation Trends */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 mb-5">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0F1B33]">
                Classroom Participation Trends
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Demonstration data · Simulated session participation & audio activity
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('engagement')}
              className="text-xs font-medium text-[#6D5BD0] hover:text-[#5B48C4] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Details <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {participationData.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-500">
              No engagement sessions available.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={participationData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="purpleFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6D5BD0" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#6D5BD0" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="navyFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0F1B33" stopOpacity={0.14} />
                      <stop offset="95%" stopColor="#0F1B33" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: '#475569' }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 12, fill: '#475569' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F1B33',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#FFFFFF',
                      fontSize: '12px',
                    }}
                    itemStyle={{ color: '#FFFFFF' }}
                    labelStyle={{ color: '#D8D1F8', marginBottom: '4px' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="participation"
                    name="Participation Index (Demo)"
                    stroke="#6D5BD0"
                    strokeWidth={2.5}
                    fill="url(#purpleFill)"
                  />
                  <Area
                    type="monotone"
                    dataKey="audioActivity"
                    name="Audio Activity (Demo)"
                    stroke="#0F1B33"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    fill="url(#navyFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Bottom Split: Daily Attendance Statistics + Explainable Teaching Insights Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <section className="lg:col-span-3 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0F1B33]">
                Daily Attendance Statistics
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Section breakdown for {overall.latestDate ?? 'latest date'} · {overall.totalDays} total days logged
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="text-xs font-medium text-[#6D5BD0] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Manage Students
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6 text-left">Section</th>
                  <th className="py-3 px-4 text-right">Registered</th>
                  <th className="py-3 px-4 text-right">Present</th>
                  <th className="py-3 px-4 text-right">Absent</th>
                  <th className="py-3 px-6 text-right">Daily Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sectionBreakdown.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No students registered yet.
                    </td>
                  </tr>
                ) : (
                  sectionBreakdown.map((row) => (
                    <tr key={row.section} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-6 font-medium text-[#0F1B33]">{row.section}</td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.total}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                        {row.present}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-red-700">
                        {row.absent}
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <div className="inline-flex items-center justify-end gap-2.5">
                          <div className="hidden sm:block h-1.5 w-20 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#6D5BD0]"
                              style={{ width: `${row.rate}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs font-semibold text-[#0F1B33] tabular-nums w-9 text-right">
                            {row.rate}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="px-6 py-3 bg-[#F8FAFC] border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              Total historical entries: <strong className="font-mono tabular-nums">{overall.totalMarks}</strong>
            </span>
            <span>
              Overall average attendance: <strong className="font-mono tabular-nums text-[#0F1B33]">{overall.overallRate}%</strong>
            </span>
          </div>
        </section>

        <section className="lg:col-span-2 rounded-xl border border-slate-200 bg-white flex flex-col">
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0F1B33]">
                Key Observations
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Explainable · Local & demo data
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('insights')}
              className="text-xs font-medium text-[#6D5BD0] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              All Insights
            </button>
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {activeInsights.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">
                All current insights have been acknowledged or dismissed.
              </div>
            ) : (
              activeInsights.map((ins) => (
                <div key={ins.id} className="px-6 py-4">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-medium text-[#5B48C4]">{ins.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ins.dataBasis}</span>
                  </div>
                  <h4 className="mt-1 text-sm font-semibold text-[#0F1B33]">{ins.title}</h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 line-clamp-2">
                    {ins.recommendation}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Recent Classroom Sessions */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h3 className="font-display text-base font-semibold text-[#0F1B33]">
              Recent Classroom Sessions
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Demonstration data · Simulated participation and audio interaction balance
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('engagement')}
            className="text-xs font-medium text-[#6D5BD0] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            View All Sessions
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-6 text-left">Session Topic</th>
                <th className="py-3 px-4 text-left">Date</th>
                <th className="py-3 px-4 text-left">Section</th>
                <th className="py-3 px-4 text-right">Participation (Sim)</th>
                <th className="py-3 px-4 text-right">Q&amp;A Turns</th>
                <th className="py-3 px-6 text-right">Student Talk %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sessions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No classroom sessions recorded yet.
                  </td>
                </tr>
              ) : (
                [...sessions]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .slice(0, 5)
                  .map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-6">
                        <span className="font-medium text-[#0F1B33]">{s.topic}</span>
                        <span className="ml-2 text-[11px] font-mono text-slate-400">{s.id}</span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {s.date}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {s.section}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold tabular-nums text-[#2563EB]">
                        {s.participationIndex}/100
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                        {s.questionTurns}
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono text-xs tabular-nums text-[#5B48C4]">
                        {s.studentTalkRatio}%
                      </td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

