import { Info, PlusCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getTodayISO } from '../data/seedData.ts';
import type { SessionEngagement } from '../types/classpulse.ts';

interface EngagementViewProps {
  sessions: SessionEngagement[];
  onAddSimulatedSession: (session: SessionEngagement) => void;
}

export function EngagementView({ sessions, onAddSimulatedSession }: EngagementViewProps) {
  const [sectionFilter, setSectionFilter] = useState('all');

  const filteredSessions = useMemo(() => {
    return [...sessions]
      .filter((s) => (sectionFilter === 'all' ? true : s.section === sectionFilter))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [sessions, sectionFilter]);

  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    () => sessions[sessions.length - 1]?.id ?? ''
  );

  const activeSession = useMemo(() => {
    return (
      filteredSessions.find((s) => s.id === selectedSessionId) ??
      filteredSessions[filteredSessions.length - 1] ??
      null
    );
  }, [filteredSessions, selectedSessionId]);

  const sections = useMemo(
    () => Array.from(new Set(sessions.map((s) => s.section))).sort(),
    [sessions]
  );

  const averages = useMemo(() => {
    if (filteredSessions.length === 0) {
      return { participation: 0, qaTurns: 0, groupMinutes: 0, studentTalk: 0 };
    }
    const len = filteredSessions.length;
    return {
      participation: Math.round(filteredSessions.reduce((a, s) => a + s.participationIndex, 0) / len),
      qaTurns: Math.round(filteredSessions.reduce((a, s) => a + s.questionTurns, 0) / len),
      groupMinutes: Math.round(filteredSessions.reduce((a, s) => a + s.groupDiscussionMinutes, 0) / len),
      studentTalk: Math.round(filteredSessions.reduce((a, s) => a + s.studentTalkRatio, 0) / len),
    };
  }, [filteredSessions]);

  const talkBalanceData = filteredSessions.map((s) => ({
    label: s.topic.length > 18 ? s.topic.slice(0, 18) + '…' : s.topic,
    instructor: s.instructorTalkRatio,
    student: s.studentTalkRatio,
    silence: s.silenceRatio,
  }));

  const trendData = filteredSessions.map((s) => ({
    date: new Date(s.date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    participation: s.participationIndex,
    audio: s.audioActivityAvg,
  }));

  const handleGenerateDemoSession = () => {
    const idx = sessions.length + 1;
    const topics = [
      'Applied Clustering Seminar',
      'Feature Engineering Lab',
      'Bias & Fairness Case Review',
      'Time Series Foundations',
      'Evaluation Metrics Workshop',
    ];
    const topic = topics[idx % topics.length];
    const section = idx % 2 === 0 ? 'Section B' : 'Section A';
    const baseP = 68 + ((idx * 7) % 21);
    const sTalk = 22 + ((idx * 9) % 22);
    const sil = 10;
    const iTalk = 100 - sTalk - sil;
    const qTurns = 7 + ((idx * 5) % 12);
    const groupMin = 8 + ((idx * 4) % 14);
    const audioAvg = Math.min(88, Math.max(46, baseP - 4));

    const timeline = Array.from({ length: 10 }, (_, k) => {
      const m = (k + 1) * 5;
      const interactionType: SessionEngagement['timeline'][number]['interactionType'] =
        m === 15 || m === 35 ? 'Q&A' : m === 25 || m === 30 ? 'Discussion' : m === 45 ? 'Pause' : 'Lecture';
      const boost = interactionType === 'Discussion' ? 14 : interactionType === 'Q&A' ? 10 : interactionType === 'Pause' ? -12 : -2;
      return {
        minute: m,
        participation: Math.max(30, Math.min(96, baseP + boost)),
        audioActivity: Math.max(20, Math.min(95, audioAvg + boost - 1)),
        interactionType,
      };
    });

    const newSession: SessionEngagement = {
      id: `SES-${101 + idx}`,
      date: getTodayISO(),
      topic,
      section,
      durationMinutes: 50,
      participationIndex: baseP,
      questionTurns: qTurns,
      groupDiscussionMinutes: groupMin,
      instructorTalkRatio: iTalk,
      studentTalkRatio: sTalk,
      silenceRatio: sil,
      audioActivityAvg: audioAvg,
      timeline,
      isSimulated: true,
      observation: `Simulated demo observation: ${groupMin} minutes of group discussion produced ${qTurns} estimated Q&A turns with a ${iTalk}% / ${sTalk}% instructor-to-student talk ratio.`,
    };
    onAddSimulatedSession(newSession);
    setSelectedSessionId(newSession.id);
  };

  return (
    <div className="space-y-6 animate-view-in">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-[#6D5BD0] mb-1">
            Demonstration Data · Simulated Classroom Metrics
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1B33]">
            Engagement Analysis
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Session-level participation indicators, audio-based interaction balance, and simulated classroom observations.
          </p>
        </div>
        <button
          type="button"
          onClick={handleGenerateDemoSession}
          className="inline-flex items-center gap-2 rounded-lg bg-[#6D5BD0] px-4 py-2 text-sm font-medium text-white hover:bg-[#5B48C4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <PlusCircle className="h-4 w-4" />
          Add Demo Session
        </button>
      </div>

      {/* Explicit Ethical & Demonstration Disclosure */}
      <div className="rounded-xl border border-[#D8D1F8] bg-[#F5F3FE] p-4 flex items-start gap-3">
        <Info className="h-5 w-5 text-[#5B48C4] shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-[#2A1F69] leading-relaxed">
          <strong className="font-semibold">Demonstration data notice:</strong> All engagement charts and observations below are simulated locally for prototype walkthroughs. ClassPulse AI does <strong>not</strong> measure a student’s actual attention, emotions, or learning ability from facial expressions.
        </div>
      </div>

      {/* Section Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
          <button
            type="button"
            onClick={() => setSectionFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              sectionFilter === 'all' ? 'bg-[#0F1B33] text-white' : 'text-slate-600 hover:text-[#0F1B33]'
            }`}
          >
            All Sections ({sessions.length})
          </button>
          {sections.map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setSectionFilter(sec)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                sectionFilter === sec ? 'bg-[#0F1B33] text-white' : 'text-slate-600 hover:text-[#0F1B33]'
              }`}
            >
              {sec}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500">
          {filteredSessions.length} simulated session{filteredSessions.length === 1 ? '' : 's'} displayed
        </span>
      </div>

      {/* Indicator Summary Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Avg Participation Indicator</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#0F1B33] tabular-nums">
            {averages.participation}
            <span className="text-sm font-normal text-slate-400"> / 100</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">Simulated composite index</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Avg Q&amp;A Turns</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#0F1B33] tabular-nums">
            {averages.qaTurns}
          </p>
          <p className="mt-1 text-xs text-slate-500">Per 50-minute demo session</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Avg Group Discussion</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#0F1B33] tabular-nums">
            {averages.groupMinutes}
            <span className="text-sm font-normal text-slate-400"> min</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">Simulated peer interaction</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Avg Student Talk Share</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#6D5BD0] tabular-nums">
            {averages.studentTalk}%
          </p>
          <p className="mt-1 text-xs text-slate-500">Simulated audio turn ratio</p>
        </div>
      </section>

      {/* Primary Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h3 className="font-display text-base font-semibold text-[#0F1B33]">
            Audio-Based Interaction Balance (Demo)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Simulated instructor talk, student talk, and pause proportions per session
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={talkBalanceData} margin={{ top: 6, right: 8, left: -18, bottom: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  angle={-18}
                  textAnchor="end"
                  interval={0}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  unit="%"
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#475569' }}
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
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '12px' }} />
                <Bar dataKey="instructor" name="Instructor Talk" stackId="a" fill="#0F1B33" />
                <Bar dataKey="student" name="Student Talk" stackId="a" fill="#6D5BD0" />
                <Bar dataKey="silence" name="Pause / Silence" stackId="a" fill="#CBD5E1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h3 className="font-display text-base font-semibold text-[#0F1B33]">
            Participation Trends Across Sessions (Demo)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Simulated session-by-session participation indicator vs. audio energy level
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#475569' }}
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
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey="participation"
                  name="Participation Index"
                  stroke="#6D5BD0"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#6D5BD0' }}
                />
                <Line
                  type="monotone"
                  dataKey="audio"
                  name="Audio Activity"
                  stroke="#0F1B33"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#0F1B33' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Session Drill-Down + Observation */}
      {activeSession && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0F1B33]">
                Session-Wise Engagement Summary
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Select any session to inspect its simulated 50-minute interaction curve
              </p>
            </div>
            <select
              value={activeSession.id}
              onChange={(e) => setSelectedSessionId(e.target.value)}
              aria-label="Select session"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-[#0F1B33] focus:border-[#6D5BD0] focus:outline-none"
            >
              {filteredSessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.date} · {s.topic} ({s.section})
                </option>
              ))}
            </select>
          </div>

          <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={activeSession.timeline.map((t) => ({
                    minute: `${t.minute}m`,
                    participation: t.participation,
                    audioActivity: t.audioActivity,
                    phase: t.interactionType,
                  }))}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="minute" tick={{ fontSize: 11, fill: '#475569' }} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F1B33',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#FFFFFF',
                      fontSize: '12px',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="participation"
                    name="Participation (Demo)"
                    stroke="#6D5BD0"
                    strokeWidth={2.5}
                    dot={{ r: 3.5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="audioActivity"
                    name="Audio Activity (Demo)"
                    stroke="#0F1B33"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="lg:col-span-4 space-y-4">
              <div>
                <p className="text-xs text-slate-500">
                  {activeSession.id} · {activeSession.section} · {activeSession.durationMinutes} min
                </p>
                <h4 className="font-display text-base font-semibold text-[#0F1B33] mt-0.5">
                  {activeSession.topic}
                </h4>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="border-t border-slate-200 pt-2">
                  <span className="text-slate-500 block">Participation</span>
                  <span className="font-mono text-base font-semibold text-[#0F1B33] tabular-nums">
                    {activeSession.participationIndex}/100
                  </span>
                </div>
                <div className="border-t border-slate-200 pt-2">
                  <span className="text-slate-500 block">Q&amp;A Turns</span>
                  <span className="font-mono text-base font-semibold text-[#0F1B33] tabular-nums">
                    {activeSession.questionTurns}
                  </span>
                </div>
                <div className="border-t border-slate-200 pt-2">
                  <span className="text-slate-500 block">Instructor Talk</span>
                  <span className="font-mono text-base font-semibold text-[#0F1B33] tabular-nums">
                    {activeSession.instructorTalkRatio}%
                  </span>
                </div>
                <div className="border-t border-slate-200 pt-2">
                  <span className="text-slate-500 block">Student Talk</span>
                  <span className="font-mono text-base font-semibold text-[#6D5BD0] tabular-nums">
                    {activeSession.studentTalkRatio}%
                  </span>
                </div>
              </div>
              <div className="rounded-lg bg-[#F5F3FE] p-3.5 text-xs leading-relaxed text-[#2A1F69]">
                <strong className="font-semibold block mb-1">Simulated Observation</strong>
                {activeSession.observation}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
