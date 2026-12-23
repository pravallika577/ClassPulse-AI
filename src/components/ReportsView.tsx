import { Download, FileSpreadsheet } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeStudentAttendanceStats } from '../services/insightEngine.ts';
import { downloadCSV } from '../services/storage.ts';
import type { AttendanceMap, SessionEngagement, StudentRecord } from '../types/classpulse.ts';

interface ReportsViewProps {
  students: StudentRecord[];
  attendance: AttendanceMap;
  sessions: SessionEngagement[];
  onNotify: (message: string) => void;
}

type ReportTab = 'daily' | 'weekly' | 'monthly' | 'effectiveness' | 'engagement';

export function ReportsView({ students, attendance, sessions, onNotify }: ReportsViewProps) {
  const sortedDates = useMemo(() => Object.keys(attendance).sort(), [attendance]);
  const [tab, setTab] = useState<ReportTab>('daily');
  const [selectedDate, setSelectedDate] = useState<string>(
    () => sortedDates[sortedDates.length - 1] ?? ''
  );

  // Daily report rows
  const dailyRows = useMemo(() => {
    const dayMap = selectedDate ? attendance[selectedDate] ?? {} : {};
    return students
      .map((s) => ({
        id: s.id,
        name: s.name,
        section: s.section,
        status: dayMap[s.id] ?? 'unmarked',
      }))
      .sort((a, b) => a.id.localeCompare(b.id));
  }, [students, attendance, selectedDate]);

  // Weekly report (last 5-7 recorded school dates)
  const weeklyDates = useMemo(() => sortedDates.slice(-5), [sortedDates]);
  const weeklySummary = useMemo(() => {
    return weeklyDates.map((date) => {
      const dayMap = attendance[date] ?? {};
      let present = 0;
      let absent = 0;
      students.forEach((s) => {
        if (dayMap[s.id] === 'present') present += 1;
        else if (dayMap[s.id] === 'absent') absent += 1;
      });
      const total = present + absent;
      const rate = total > 0 ? Math.round((present / total) * 100) : 0;
      return { date, present, absent, total, rate };
    });
  }, [weeklyDates, attendance, students]);

  // Monthly report (student-level rollup over all recorded dates grouped by month)
  const monthlyRows = useMemo(() => {
    return students
      .map((s) => {
        const stats = computeStudentAttendanceStats(s.id, attendance);
        return {
          id: s.id,
          name: s.name,
          section: s.section,
          present: stats.present,
          absent: stats.absent,
          total: stats.total,
          rate: stats.rate,
        };
      })
      .sort((a, b) => a.rate - b.rate);
  }, [students, attendance]);

  // Engagement & Effectiveness summary rows
  const engagementRows = useMemo(() => {
    return [...sessions].sort((a, b) => b.date.localeCompare(a.date));
  }, [sessions]);

  const effectivenessRows = useMemo(() => {
    return [...sessions]
      .map((s) => {
        const balanceScore = Math.max(0, 100 - Math.abs(s.instructorTalkRatio - 50) * 1.4);
        const qaScore = Math.min(100, s.questionTurns * 5.5);
        const composite = Math.round(s.participationIndex * 0.5 + balanceScore * 0.3 + qaScore * 0.2);
        const rating =
          composite >= 80
            ? 'Highly Effective'
            : composite >= 68
            ? 'Balanced'
            : 'Needs More Interaction';
        return {
          ...s,
          effectivenessIndex: composite,
          rating,
          recommendation:
            s.instructorTalkRatio >= 65
              ? 'Add a 3-min pair-share midpoint check.'
              : s.questionTurns < 10
              ? 'Prompt 2–3 open-ended diagnostic questions.'
              : 'Retain this discussion cadence as template.',
        };
      })
      .sort((a, b) => b.effectivenessIndex - a.effectivenessIndex);
  }, [sessions]);

  const handleExportCSV = () => {
    if (tab === 'daily') {
      const dateLabel = selectedDate || 'daily';
      downloadCSV(
        `classpulse-daily-attendance-${dateLabel}.csv`,
        ['Date', 'Student ID', 'Student Name', 'Section', 'Status'],
        dailyRows.map((r) => [dateLabel, r.id, r.name, r.section, r.status])
      );
      onNotify(`Downloaded daily attendance CSV for ${dateLabel}.`);
      return;
    }

    if (tab === 'weekly') {
      downloadCSV(
        `classpulse-weekly-attendance-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Date', 'Present', 'Absent', 'Total Marked', 'Attendance %'],
        weeklySummary.map((r) => [r.date, r.present, r.absent, r.total, `${r.rate}%`])
      );
      onNotify('Downloaded weekly attendance CSV report.');
      return;
    }

    if (tab === 'monthly') {
      downloadCSV(
        `classpulse-monthly-attendance-${new Date().toISOString().slice(0, 7)}.csv`,
        ['Student ID', 'Student Name', 'Section', 'Present Days', 'Absent Days', 'Total Days', 'Attendance %'],
        monthlyRows.map((r) => [r.id, r.name, r.section, r.present, r.absent, r.total, `${r.rate}%`])
      );
      onNotify('Downloaded monthly student attendance CSV report.');
      return;
    }

    if (tab === 'effectiveness') {
      downloadCSV(
        `classpulse-session-effectiveness-${new Date().toISOString().slice(0, 10)}.csv`,
        [
          'Session ID',
          'Date',
          'Topic',
          'Section',
          'Effectiveness Indicator (Demo)',
          'Rating',
          'Participation Index (Demo)',
          'Instructor Talk %',
          'Student Talk %',
          'Suggested Improvement',
        ],
        effectivenessRows.map((r) => [
          r.id,
          r.date,
          r.topic,
          r.section,
          r.effectivenessIndex,
          r.rating,
          r.participationIndex,
          `${r.instructorTalkRatio}%`,
          `${r.studentTalkRatio}%`,
          r.recommendation,
        ])
      );
      onNotify('Downloaded session effectiveness CSV report (labeled as simulated demo data).');
      return;
    }

    downloadCSV(
      `classpulse-engagement-demo-summary-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Session ID',
        'Date',
        'Topic',
        'Section',
        'Duration (min)',
        'Participation Index (Demo)',
        'Q&A Turns (Demo)',
        'Group Discussion (min, Demo)',
        'Instructor Talk % (Demo)',
        'Student Talk % (Demo)',
        'Data Classification',
      ],
      engagementRows.map((s) => [
        s.id,
        s.date,
        s.topic,
        s.section,
        s.durationMinutes,
        s.participationIndex,
        s.questionTurns,
        s.groupDiscussionMinutes,
        `${s.instructorTalkRatio}%`,
        `${s.studentTalkRatio}%`,
        'Simulated Demonstration Data',
      ])
    );
    onNotify('Downloaded engagement summary CSV (labeled as simulated demo data).');
  };

  return (
    <div className="space-y-6 animate-view-in">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-[#6D5BD0] mb-1">
            Client-Side CSV Export · Offline Generated
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1B33]">
            Reports
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Generate daily, weekly, and monthly attendance reports plus engagement summaries directly in your browser.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCSV}
          className="inline-flex items-center gap-2 rounded-lg bg-[#6D5BD0] px-4 py-2 text-sm font-medium text-white hover:bg-[#5B48C4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-4 w-4" />
          Download CSV Report
        </button>
      </div>

      {/* Report Type Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
          {(
            [
              { id: 'daily', label: 'Daily Attendance' },
              { id: 'weekly', label: 'Weekly Attendance' },
              { id: 'monthly', label: 'Monthly Attendance' },
              { id: 'effectiveness', label: 'Session Effectiveness' },
              { id: 'engagement', label: 'Engagement Summary' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id ? 'bg-[#0F1B33] text-white' : 'text-slate-600 hover:text-[#0F1B33]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'daily' && sortedDates.length > 0 && (
          <div className="flex items-center gap-2">
            <label htmlFor="report-date-select" className="text-xs font-medium text-slate-600">
              Date:
            </label>
            <select
              id="report-date-select"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-[#0F1B33] focus:border-[#6D5BD0] focus:outline-none"
            >
              {[...sortedDates].reverse().map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* DAILY REPORT */}
      {tab === 'daily' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-[#6D5BD0]" />
              <h3 className="font-display text-base font-semibold text-[#0F1B33]">
                Daily Attendance Report ({selectedDate || 'No date'})
              </h3>
            </div>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {dailyRows.filter((r) => r.status === 'present').length} present ·{' '}
              {dailyRows.filter((r) => r.status === 'absent').length} absent
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6 text-left">Student ID</th>
                  <th className="py-3 px-4 text-left">Student Name</th>
                  <th className="py-3 px-4 text-left">Section</th>
                  <th className="py-3 px-6 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dailyRows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6 font-mono text-xs text-[#0F1B33]">{row.id}</td>
                    <td className="py-3 px-4 font-medium text-[#0F1B33]">{row.name}</td>
                    <td className="py-3 px-4 text-slate-600">{row.section}</td>
                    <td
                      className={`py-3 px-6 text-right text-xs font-semibold capitalize ${
                        row.status === 'present'
                          ? 'text-emerald-700'
                          : row.status === 'absent'
                          ? 'text-red-700'
                          : 'text-slate-400'
                      }`}
                    >
                      {row.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* WEEKLY REPORT */}
      {tab === 'weekly' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="font-display text-base font-semibold text-[#0F1B33] mb-4">
              Weekly Attendance Snapshot (Last {weeklySummary.length} Class Days)
            </h3>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklySummary} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F1B33',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#FFFFFF',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="rate" name="Attendance Rate (%)" fill="#6D5BD0" radius={[4, 4, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-6 text-left">Date</th>
                    <th className="py-3 px-4 text-right">Present</th>
                    <th className="py-3 px-4 text-right">Absent</th>
                    <th className="py-3 px-4 text-right">Marked</th>
                    <th className="py-3 px-6 text-right">Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {weeklySummary.map((r) => (
                    <tr key={r.date} className="hover:bg-slate-50/70">
                      <td className="py-3 px-6 font-mono text-xs text-[#0F1B33]">{r.date}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">{r.present}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">{r.absent}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">{r.total}</td>
                      <td className="py-3 px-6 text-right font-mono text-xs font-semibold tabular-nums text-[#0F1B33]">{r.rate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* MONTHLY REPORT */}
      {tab === 'monthly' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0F1B33]">
                Monthly Student Attendance Summary
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Aggregated across all {sortedDates.length} recorded local dates, sorted lowest-to-highest for easy follow-up.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6 text-left">Student ID</th>
                  <th className="py-3 px-4 text-left">Student Name</th>
                  <th className="py-3 px-4 text-left">Section</th>
                  <th className="py-3 px-4 text-right">Present</th>
                  <th className="py-3 px-4 text-right">Absent</th>
                  <th className="py-3 px-4 text-right">Total Days</th>
                  <th className="py-3 px-6 text-right">Attendance %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlyRows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6 font-mono text-xs text-[#0F1B33]">{r.id}</td>
                    <td className="py-3 px-4 font-medium text-[#0F1B33]">{r.name}</td>
                    <td className="py-3 px-4 text-slate-600">{r.section}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">{r.present}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">{r.absent}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">{r.total}</td>
                    <td
                      className={`py-3 px-6 text-right font-mono text-xs font-semibold tabular-nums ${
                        r.total >= 3 && r.rate < 80 ? 'text-red-700' : 'text-[#0F1B33]'
                      }`}
                    >
                      {r.rate}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SESSION EFFECTIVENESS REPORT */}
      {tab === 'effectiveness' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="font-display text-base font-semibold text-[#0F1B33]">
              Session Effectiveness Report
            </h3>
            <p className="text-xs text-[#5B48C4] mt-0.5">
              Demonstration data · Combines simulated participation index, talk-ratio balance, and Q&amp;A turn density
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6 text-left">Session</th>
                  <th className="py-3 px-4 text-left">Date</th>
                  <th className="py-3 px-4 text-right">Indicator</th>
                  <th className="py-3 px-4 text-left">Profile</th>
                  <th className="py-3 px-6 text-left">Actionable Suggestion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {effectivenessRows.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-6">
                      <span className="font-medium text-[#0F1B33] block">{s.topic}</span>
                      <span className="text-xs text-slate-400">{s.section} · {s.id}</span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">{s.date}</td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold tabular-nums text-[#2563EB]">
                      {s.effectivenessIndex}/100
                    </td>
                    <td className={`py-3.5 px-4 text-xs font-medium whitespace-nowrap ${
                      s.rating === 'Highly Effective'
                        ? 'text-emerald-700'
                        : s.rating === 'Balanced'
                        ? 'text-[#5B48C4]'
                        : 'text-amber-700'
                    }`}>
                      {s.rating}
                    </td>
                    <td className="py-3.5 px-6 text-xs text-slate-600">{s.recommendation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ENGAGEMENT SUMMARY */}
      {tab === 'engagement' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0F1B33]">
                Classroom Engagement Summary Report
              </h3>
              <p className="text-xs text-[#5B48C4] mt-0.5">
                Demonstration data · Exported CSV explicitly labels all simulated fields
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6 text-left">Session</th>
                  <th className="py-3 px-4 text-left">Date</th>
                  <th className="py-3 px-4 text-left">Section</th>
                  <th className="py-3 px-4 text-right">Participation</th>
                  <th className="py-3 px-4 text-right">Q&amp;A Turns</th>
                  <th className="py-3 px-4 text-right">Instructor %</th>
                  <th className="py-3 px-6 text-right">Student %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {engagementRows.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6">
                      <span className="font-medium text-[#0F1B33] block">{s.topic}</span>
                      <span className="text-xs font-mono text-slate-400">{s.id}</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">{s.date}</td>
                    <td className="py-3 px-4 text-slate-600">{s.section}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums text-[#6D5BD0]">
                      {s.participationIndex}/100
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                      {s.questionTurns}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                      {s.instructorTalkRatio}%
                    </td>
                    <td className="py-3 px-6 text-right font-mono text-xs tabular-nums text-emerald-700">
                      {s.studentTalkRatio}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
