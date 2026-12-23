import type { AttendanceMap, SessionEngagement, StudentRecord, TeachingInsight } from '../types/classpulse.ts';

export function computeStudentAttendanceStats(
  studentId: string,
  attendance: AttendanceMap
): { present: number; absent: number; total: number; rate: number } {
  let present = 0;
  let absent = 0;
  Object.values(attendance).forEach((dayRecord) => {
    const status = dayRecord[studentId];
    if (status === 'present') present += 1;
    else if (status === 'absent') absent += 1;
  });
  const total = present + absent;
  const rate = total === 0 ? 100 : Math.round((present / total) * 100);
  return { present, absent, total, rate };
}

export function computeOverallAttendance(
  students: StudentRecord[],
  attendance: AttendanceMap
): {
  totalDays: number;
  totalMarks: number;
  presentMarks: number;
  absentMarks: number;
  overallRate: number;
  latestDate: string | null;
  latestPresent: number;
  latestAbsent: number;
  latestRate: number;
} {
  const dates = Object.keys(attendance).sort();
  const studentIds = new Set(students.map((s) => s.id));

  let presentMarks = 0;
  let absentMarks = 0;

  dates.forEach((d) => {
    const day = attendance[d];
    Object.entries(day).forEach(([sid, status]) => {
      if (!studentIds.has(sid)) return;
      if (status === 'present') presentMarks += 1;
      else if (status === 'absent') absentMarks += 1;
    });
  });

  const totalMarks = presentMarks + absentMarks;
  const overallRate = totalMarks === 0 ? 0 : Math.round((presentMarks / totalMarks) * 100);

  const latestDate = dates.length > 0 ? dates[dates.length - 1] : null;
  let latestPresent = 0;
  let latestAbsent = 0;
  if (latestDate) {
    const day = attendance[latestDate];
    students.forEach((s) => {
      const status = day[s.id];
      if (status === 'present') latestPresent += 1;
      else if (status === 'absent') latestAbsent += 1;
    });
  }
  const latestTotal = latestPresent + latestAbsent;
  const latestRate = latestTotal === 0 ? 0 : Math.round((latestPresent / latestTotal) * 100);

  return {
    totalDays: dates.length,
    totalMarks,
    presentMarks,
    absentMarks,
    overallRate,
    latestDate,
    latestPresent,
    latestAbsent,
    latestRate,
  };
}

/**
 * Deterministic, explainable insight generator.
 * Computes transparent observations strictly from local attendance records and
 * clearly labeled simulated session engagement data — no black-box or fabricated AI claims.
 */
export function generateExplainableInsights(params: {
  students: StudentRecord[];
  attendance: AttendanceMap;
  sessions: SessionEngagement[];
  acknowledgedIds: string[];
  dismissedIds: string[];
}): TeachingInsight[] {
  const { students, attendance, sessions, acknowledgedIds, dismissedIds } = params;
  const insights: TeachingInsight[] = [];

  const ackSet = new Set(acknowledgedIds);
  const disSet = new Set(dismissedIds);

  const statusFor = (id: string): TeachingInsight['status'] => {
    if (disSet.has(id)) return 'dismissed';
    if (ackSet.has(id)) return 'acknowledged';
    return 'active';
  };

  // 1. Attendance observations (Real local data)
  const overall = computeOverallAttendance(students, attendance);
  const atRiskStudents = students
    .map((s) => ({ student: s, stats: computeStudentAttendanceStats(s.id, attendance) }))
    .filter((entry) => entry.stats.total >= 3 && entry.stats.rate < 80)
    .sort((a, b) => a.stats.rate - b.stats.rate);

  if (atRiskStudents.length > 0) {
    const topNames = atRiskStudents
      .slice(0, 3)
      .map((e) => `${e.student.name} (${e.stats.rate}%)`)
      .join(', ');
    insights.push({
      id: 'INS-ATT-FOLLOWUP',
      category: 'Attendance',
      priority: 'high',
      title: `${atRiskStudents.length} student${atRiskStudents.length > 1 ? 's' : ''} below 80% attendance threshold`,
      explanation: `Local attendance logs show repeated absences across recorded class dates for: ${topNames}.`,
      recommendation:
        'Offer a brief private check-in and share session summary notes so missed learners can stay current without penalty.',
      evidence: `Derived from ${overall.totalDays} local attendance dates · threshold set to < 80% present rate.`,
      dataBasis: 'Local Attendance',
      status: statusFor('INS-ATT-FOLLOWUP'),
    });
  } else if (overall.totalMarks > 0) {
    insights.push({
      id: 'INS-ATT-HEALTHY',
      category: 'Attendance',
      priority: 'low',
      title: `Consistent attendance averaging ${overall.overallRate}%`,
      explanation: `All ${students.length} registered students with at least 3 recorded dates remain at or above the 80% attendance threshold.`,
      recommendation: 'Maintain current scheduling cadence and continue sharing concise lesson previews before class.',
      evidence: `Computed across ${overall.totalMarks} local attendance entries (${overall.presentMarks} present, ${overall.absentMarks} absent).`,
      dataBasis: 'Local Attendance',
      status: statusFor('INS-ATT-HEALTHY'),
    });
  }

  // 2. Section-wise attendance comparison
  const sections = Array.from(new Set(students.map((s) => s.section)));
  if (sections.length >= 2) {
    const secStats = sections.map((sec) => {
      const secStudents = students.filter((s) => s.section === sec);
      const secCalc = computeOverallAttendance(secStudents, attendance);
      return { section: sec, rate: secCalc.overallRate, count: secStudents.length };
    });
    secStats.sort((a, b) => b.rate - a.rate);
    const gap = secStats[0].rate - secStats[secStats.length - 1].rate;
    if (gap >= 4) {
      insights.push({
        id: 'INS-ATT-SECTION-GAP',
        category: 'Attendance',
        priority: 'medium',
        title: `${gap}% attendance gap between ${secStats[0].section} and ${secStats[secStats.length - 1].section}`,
        explanation: `${secStats[0].section} averages ${secStats[0].rate}% attendance (${secStats[0].count} students), compared to ${secStats[secStats.length - 1].rate}% in ${secStats[secStats.length - 1].section}.`,
        recommendation: 'Review start times, lab transitions, or deadline overlap for the lower-attending section.',
        evidence: `Direct section comparison over ${overall.totalDays} locally stored class dates.`,
        dataBasis: 'Local Attendance',
        status: statusFor('INS-ATT-SECTION-GAP'),
      });
    }
  }

  // 3. Simulated classroom session summary
  if (sessions.length > 0) {
    const avgParticipation = Math.round(
      sessions.reduce((acc, s) => acc + s.participationIndex, 0) / sessions.length
    );
    const avgStudentTalk = Math.round(
      sessions.reduce((acc, s) => acc + s.studentTalkRatio, 0) / sessions.length
    );
    const avgInstructorTalk = Math.round(
      sessions.reduce((acc, s) => acc + s.instructorTalkRatio, 0) / sessions.length
    );
    const latest = sessions[sessions.length - 1];

    insights.push({
      id: 'INS-SES-SUMMARY',
      category: 'Session Summary',
      priority: 'low',
      title: `Most recent session: "${latest.topic}"`,
      explanation: `In simulated session telemetry, "${latest.topic}" (${latest.section}) recorded a ${latest.participationIndex}/100 participation indicator with ${latest.questionTurns} Q&A turns and ${latest.groupDiscussionMinutes} min of group discussion.`,
      recommendation:
        'Use the discussion prompts from this session as a reusable template for concept-dense units next week.',
      evidence: `Simulated dataset · ${sessions.length} sessions · avg participation ${avgParticipation}/100.`,
      dataBasis: 'Simulated Engagement',
      status: statusFor('INS-SES-SUMMARY'),
    });

    // 4. Participation trend analysis
    const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
    const half = Math.max(1, Math.floor(sorted.length / 2));
    const earlyAvg = Math.round(
      sorted.slice(0, half).reduce((sum, s) => sum + s.participationIndex, 0) / half
    );
    const recentAvg = Math.round(
      sorted.slice(-half).reduce((sum, s) => sum + s.participationIndex, 0) / half
    );
    const delta = recentAvg - earlyAvg;

    insights.push({
      id: 'INS-TREND-PARTICIPATION',
      category: 'Participation Trend',
      priority: delta < -3 ? 'high' : 'low',
      title:
        delta >= 0
          ? `Simulated participation trend rose by +${delta} points`
          : `Simulated participation trend softened by ${delta} points`,
      explanation: `Across the chronological demo sequence, the participation indicator moved from ${earlyAvg}/100 in earlier sessions to ${recentAvg}/100 in more recent sessions.`,
      recommendation:
        delta >= 0
          ? 'Keep alternating direct explanation with brief pair-share blocks to sustain momentum.'
          : 'Re-introduce structured mid-session checks around minutes 15–20 when talk ratios drift toward lecture.',
      evidence: `Demo data average comparison: first ${half} session(s) (${earlyAvg}) vs last ${half} session(s) (${recentAvg}).`,
      dataBasis: 'Simulated Engagement',
      status: statusFor('INS-TREND-PARTICIPATION'),
    });

    // 5. Interaction suggestion based on lecture-heavy sessions
    const lectureHeavy = sessions.filter((s) => s.instructorTalkRatio >= 65);
    if (lectureHeavy.length > 0) {
      const sampleTopic = lectureHeavy[0].topic;
      insights.push({
        id: 'INS-INT-BALANCE',
        category: 'Interaction Suggestion',
        priority: 'medium',
        title: `Rebalance talk ratios in ${lectureHeavy.length} lecture-heavy session${lectureHeavy.length > 1 ? 's' : ''}`,
        explanation: `Overall simulated talk balance is ${avgInstructorTalk}% instructor to ${avgStudentTalk}% student speech. "${sampleTopic}" reached ${lectureHeavy[0].instructorTalkRatio}% instructor talk.`,
        recommendation:
          'Insert one 3-minute peer explanation prompt or anonymous poll every 15 minutes during derivation-heavy segments.',
        evidence: `Rule-based threshold: instructorTalkRatio >= 65% in simulated session summaries.`,
        dataBasis: 'Simulated Engagement',
        status: statusFor('INS-INT-BALANCE'),
      });
    }

    // 6. Combined Teacher Recommendation
    const lowSession = [...sessions].sort((a, b) => a.participationIndex - b.participationIndex)[0];
    insights.push({
      id: 'INS-REC-TEACHER',
      category: 'Teacher Recommendation',
      priority: 'medium',
      title: 'Pair attendance check-ins with quick concept recaps',
      explanation: `Combining local attendance (${overall.latestRate}% on the latest date) with simulated participation data suggests the lowest interaction occurred during "${lowSession.topic}" (${lowSession.participationIndex}/100).`,
      recommendation:
        'Open the next class with a 4-minute recap slide covering key takeaways from that topic before moving to new material.',
      evidence: `Combines real local attendance rate (${overall.latestRate}%) with simulated minimum session index (${lowSession.id}).`,
      dataBasis: 'Combined Local & Demo',
      status: statusFor('INS-REC-TEACHER'),
    });
  }

  return insights;
}
