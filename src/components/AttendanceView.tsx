import {
  Camera,
  CameraOff,
  Check,
  History,
  ScanFace,
  Search,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getTodayISO } from '../data/seedData.ts';
import { computeStudentAttendanceStats } from '../services/insightEngine.ts';
import type {
  AttendanceMap,
  AttendanceMetaMap,
  AttendanceStatus,
  StudentRecord,
} from '../types/classpulse.ts';

interface RecognitionScanResult {
  matched: Array<{ id: string; name: string; section: string; confidence: number }>;
  skippedNoConsent: Array<{ id: string; name: string; section: string }>;
  absentOrUnseen: Array<{ id: string; name: string; section: string }>;
  note?: string;
}

interface AttendanceViewProps {
  students: StudentRecord[];
  attendance: AttendanceMap;
  attendanceMeta?: AttendanceMetaMap;
  allowLocalCameraPreview: boolean;
  onSetAttendance: (date: string, studentId: string, status: AttendanceStatus) => void;
  onMarkAll: (date: string, status: AttendanceStatus, section?: string) => void;
  onRunSimulatedRecognition: (
    date: string,
    section?: string
  ) => Promise<RecognitionScanResult>;
  onCameraActiveChange: (active: boolean) => void;
}

export function AttendanceView({
  students,
  attendance,
  attendanceMeta,
  allowLocalCameraPreview,
  onSetAttendance,
  onMarkAll,
  onRunSimulatedRecognition,
  onCameraActiveChange,
}: AttendanceViewProps) {
  const availableDates = useMemo(() => {
    const keys = Object.keys(attendance).sort();
    const today = getTodayISO();
    if (!keys.includes(today)) keys.push(today);
    return keys.sort();
  }, [attendance]);

  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const keys = Object.keys(attendance).sort();
    return keys.length > 0 ? keys[keys.length - 1] : getTodayISO();
  });
  const [tab, setTab] = useState<'mark' | 'scan' | 'history'>('mark');
  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  // Optional local framing camera preview + simulated OpenCV scan state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [lastScanResult, setLastScanResult] = useState<RecognitionScanResult | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    onCameraActiveChange(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      onCameraActiveChange(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startLocalPreview = async () => {
    setCameraError(null);
    if (!allowLocalCameraPreview) {
      setCameraError(
        'Local camera preview is disabled in Privacy Settings. Enable it there to open the camera.'
      );
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'This browser environment does not expose a camera stream. You can still run the Simulated Recognition Scan below.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraActive(true);
      onCameraActiveChange(true);
    } catch {
      setCameraError(
        'Camera permission was denied or no webcam was found. Simulated Recognition Scan still works without hardware.'
      );
      stopCamera();
    }
  };

  const handleRunScan = async () => {
    setScanning(true);
    try {
      await new Promise((r) => setTimeout(r, 950));
      const result = await onRunSimulatedRecognition(
        selectedDate,
        sectionFilter === 'all' ? undefined : sectionFilter
      );
      setLastScanResult(result);
    } finally {
      setScanning(false);
    }
  };

  const dayRecord = attendance[selectedDate] ?? {};
  const dayMeta = attendanceMeta?.[selectedDate] ?? {};

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => (sectionFilter === 'all' ? true : s.section === sectionFilter))
      .filter((s) =>
        q ? s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q) : true
      )
      .sort((a, b) => a.id.localeCompare(b.id));
  }, [students, sectionFilter, search]);

  const dailySummary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let unmarked = 0;
    let consented = 0;
    students.forEach((s) => {
      if (s.biometricConsent) consented += 1;
      const status = dayRecord[s.id];
      if (status === 'present') present += 1;
      else if (status === 'absent') absent += 1;
      else unmarked += 1;
    });
    const marked = present + absent;
    const rate = marked > 0 ? Math.round((present / marked) * 100) : 0;
    return { present, absent, unmarked, marked, rate, consented };
  }, [students, dayRecord]);

  const historyRows = useMemo(() => {
    return [...Object.keys(attendance)]
      .sort((a, b) => b.localeCompare(a))
      .map((date) => {
        const rec = attendance[date] ?? {};
        let present = 0;
        let absent = 0;
        students.forEach((s) => {
          if (rec[s.id] === 'present') present += 1;
          else if (rec[s.id] === 'absent') absent += 1;
        });
        const total = present + absent;
        const rate = total > 0 ? Math.round((present / total) * 100) : 0;
        return { date, present, absent, total, rate };
      });
  }, [attendance, students]);

  const sections = useMemo(
    () => Array.from(new Set(students.map((s) => s.section))).sort(),
    [students]
  );

  return (
    <div className="space-y-6 animate-view-in">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-[#6D5BD0] mb-1">
            Consent-Gated Smart Attendance · SQLite Ledger
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1B33]">
            Attendance
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Run automated recognition simulations for consented students, review history, and manually correct any record.
          </p>
        </div>

        {/* Sub-view segmented tabs */}
        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg w-fit shrink-0">
          <button
            type="button"
            onClick={() => setTab('mark')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'mark' ? 'bg-[#0F1B33] text-white' : 'text-slate-600 hover:text-[#0F1B33]'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            Manual Sheet
          </button>
          <button
            type="button"
            onClick={() => setTab('scan')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'scan' ? 'bg-[#6D5BD0] text-white' : 'text-slate-600 hover:text-[#0F1B33]'
            }`}
          >
            <ScanFace className="h-3.5 w-3.5" />
            Auto Scan (Demo)
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'history' ? 'bg-[#0F1B33] text-white' : 'text-slate-600 hover:text-[#0F1B33]'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            History
          </button>
        </div>
      </div>

      {/* MANUAL SHEET TAB */}
      {tab === 'mark' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-600" htmlFor="attendance-date">
                  Attendance Date
                </label>
                <span className="text-xs text-slate-400">
                  {availableDates.length} dates recorded
                </span>
              </div>
              <input
                id="attendance-date"
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-[#0F1B33] focus:border-[#6D5BD0] focus:outline-none focus:ring-2 focus:ring-[#6D5BD0]/20"
              />
            </div>

            <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Present</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                  {dailySummary.present}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Absent</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-red-700 tabular-nums">
                  {dailySummary.absent}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Unmarked</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-slate-600 tabular-nums">
                  {dailySummary.unmarked}
                </p>
              </div>
              <div className="rounded-xl border border-[#D8D1F8] bg-[#F5F3FE] p-4">
                <p className="text-xs text-[#5B48C4]">Day Rate</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-[#0F1B33] tabular-nums">
                  {dailySummary.rate}%
                </p>
              </div>
            </div>
          </div>

          {/* Filter & Bulk Controls */}
          <div className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
            <div className="flex flex-col sm:flex-row gap-3 flex-1">
              <div className="relative flex-1 max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter student name or ID..."
                  className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-[#0F1B33] focus:border-[#6D5BD0] focus:outline-none focus:ring-2 focus:ring-[#6D5BD0]/20"
                />
              </div>
              <select
                value={sectionFilter}
                onChange={(e) => setSectionFilter(e.target.value)}
                aria-label="Filter section"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F1B33] focus:border-[#6D5BD0] focus:outline-none"
              >
                <option value="all">All Sections</option>
                {sections.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setTab('scan')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#6D5BD0] px-3 py-2 text-xs font-medium text-white hover:bg-[#5B48C4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ScanFace className="h-3.5 w-3.5" />
                Run Auto Scan
              </button>
              <button
                type="button"
                onClick={() =>
                  onMarkAll(
                    selectedDate,
                    'present',
                    sectionFilter === 'all' ? undefined : sectionFilter
                  )
                }
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Mark All Present
              </button>
              <button
                type="button"
                onClick={() =>
                  onMarkAll(
                    selectedDate,
                    'absent',
                    sectionFilter === 'all' ? undefined : sectionFilter
                  )
                }
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 hover:bg-red-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Mark All Absent
              </button>
            </div>
          </div>

          {/* Marking Table */}
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-6 text-left">Student ID</th>
                    <th className="py-3 px-4 text-left">Student Name</th>
                    <th className="py-3 px-4 text-left">Section</th>
                    <th className="py-3 px-4 text-left">Record Source</th>
                    <th className="py-3 px-4 text-right">Overall %</th>
                    <th className="py-3 px-6 text-right">Manual Correction ({selectedDate})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        No students available for this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((student) => {
                      const status = dayRecord[student.id];
                      const meta = dayMeta[student.id];
                      const stats = computeStudentAttendanceStats(student.id, attendance);
                      const isSim = meta?.method === 'simulated-recognition';
                      return (
                        <tr key={student.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-6 font-mono text-xs font-medium text-[#0F1B33] whitespace-nowrap">
                            {student.id}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="font-medium text-[#0F1B33]">{student.name}</span>
                            {!student.biometricConsent && (
                              <span className="ml-2 text-[11px] text-amber-700 font-medium">
                                · Manual-only
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                            {student.section}
                          </td>
                          <td className="py-3 px-4 text-xs whitespace-nowrap">
                            {!status ? (
                              <span className="text-slate-400">Unmarked</span>
                            ) : isSim ? (
                              <span className="text-[#5B48C4] font-medium">
                                Simulated CV{meta?.confidence ? ` (${meta.confidence}%)` : ''}
                              </span>
                            ) : (
                              <span className="text-slate-600">Manual Entry</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                            {stats.rate}%
                          </td>
                          <td className="py-3 px-6 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onSetAttendance(selectedDate, student.id, 'present')}
                                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                                  status === 'present'
                                    ? 'bg-emerald-700 border-emerald-700 text-white'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-emerald-50 hover:border-emerald-200'
                                }`}
                              >
                                <Check className="h-3.5 w-3.5" />
                                Present
                              </button>
                              <button
                                type="button"
                                onClick={() => onSetAttendance(selectedDate, student.id, 'absent')}
                                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                                  status === 'absent'
                                    ? 'bg-red-700 border-red-700 text-white'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-red-50 hover:border-red-200'
                                }`}
                              >
                                <X className="h-3.5 w-3.5" />
                                Absent
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* AUTOMATED FACIAL RECOGNITION DEMO TAB */}
      {tab === 'scan' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#D8D1F8] bg-[#F5F3FE] p-4 flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-[#5B48C4] shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-[#2A1F69] leading-relaxed">
              <strong className="font-semibold">Privacy &amp; Simulation Notice:</strong> This demonstration simulates how an offline Python + OpenCV recognition pipeline identifies registered students and marks attendance for <strong>{selectedDate}</strong>. Students without <strong>biometric consent</strong> ({students.length - dailySummary.consented}) are automatically skipped and never scanned. Zero images or video frames are saved or uploaded.
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#0F1B33]">
                    Offline OpenCV Recognition Viewport (Demo)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Date: {selectedDate} · Filter: {sectionFilter === 'all' ? 'All Sections' : sectionFilter}
                  </p>
                </div>
                <select
                  value={sectionFilter}
                  onChange={(e) => setSectionFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-[#0F1B33]"
                >
                  <option value="all">All Sections</option>
                  {sections.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-6 space-y-4">
                <div className="relative aspect-video w-full rounded-xl bg-[#0F1B33] overflow-hidden flex items-center justify-center">
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                  />

                  {/* Simulated OpenCV Framing Overlay while scanning */}
                  {(scanning || lastScanResult) && (
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-6">
                      <div className="relative w-3/4 h-3/4 border-2 border-[#8B7CE0]/80 rounded-xl flex flex-col justify-between p-3">
                        <div className="flex justify-between text-[11px] font-mono text-[#ECE8FC]">
                          <span>
                            {scanning ? 'SCANNING CONSENTED ROSTER (SIM)...' : 'SIMULATED SCAN COMPLETE'}
                          </span>
                          <span>0 B STORED</span>
                        </div>
                        <div className="flex justify-between text-[11px] font-mono text-emerald-300">
                          <span>
                            {scanning
                              ? 'Checking consent ledger...'
                              : `MATCHED: ${lastScanResult?.matched.length ?? 0}`}
                          </span>
                          <span className="text-amber-300">
                            SKIPPED: {lastScanResult?.skippedNoConsent.length ?? students.length - dailySummary.consented}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {!cameraActive && !scanning && !lastScanResult && (
                    <div className="text-center px-6 py-8 max-w-md space-y-3">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 text-[#D8D1F8]">
                        <ScanFace className="h-6 w-6" />
                      </div>
                      <h4 className="font-display text-base font-semibold text-white">
                        Ready for Local Recognition Demo
                      </h4>
                      <p className="text-xs leading-relaxed text-slate-300">
                        Optionally open your local camera for live framing, or click <strong>Run Simulated Recognition Scan</strong> to mark consented students in SQLite.
                      </p>
                    </div>
                  )}

                  {cameraActive && (
                    <div className="absolute top-3 left-3 rounded-md bg-[#0F1B33]/85 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                      Local preview only · Not recording · Zero upload
                    </div>
                  )}
                </div>

                {cameraError && (
                  <p className="text-xs font-medium text-red-700" role="alert">
                    {cameraError}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={scanning}
                      onClick={handleRunScan}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#6D5BD0] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5B48C4] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                    >
                      <ScanFace className="h-4 w-4" />
                      {scanning ? 'Running Simulated Scan...' : 'Run Simulated Recognition Scan'}
                    </button>

                    {cameraActive ? (
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-800 hover:bg-red-100 cursor-pointer whitespace-nowrap"
                      >
                        <CameraOff className="h-4 w-4" />
                        Stop Camera
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={startLocalPreview}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-[#0F1B33] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        <Camera className="h-4 w-4" />
                        Open Local Camera
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('mark')}
                    className="text-xs font-medium text-[#6D5BD0] hover:underline cursor-pointer"
                  >
                    Review &amp; Correct Sheet →
                  </button>
                </div>
              </div>
            </section>

            {/* Scan Results Breakdown */}
            <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h3 className="font-display text-base font-semibold text-[#0F1B33]">
                  Recognition Outcome
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Biometric consent enforcement &amp; simulated confidence
                </p>
              </div>

              {!lastScanResult ? (
                <div className="p-6 text-xs text-slate-600 space-y-3">
                  <p>
                    Click <strong>Run Simulated Recognition Scan</strong> to test consent-aware automated attendance marking.
                  </p>
                  <div className="border-t border-slate-100 pt-3 space-y-1.5">
                    <p>
                      Eligible (Consent Granted):{' '}
                      <strong className="font-mono text-emerald-700">{dailySummary.consented}</strong>
                    </p>
                    <p>
                      Protected (Manual-Only):{' '}
                      <strong className="font-mono text-amber-700">
                        {students.length - dailySummary.consented}
                      </strong>
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-5 space-y-4 max-h-[420px] overflow-y-auto text-xs">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-emerald-50 p-2.5 border border-emerald-100">
                      <p className="font-mono text-lg font-semibold text-emerald-800">
                        {lastScanResult.matched.length}
                      </p>
                      <p className="text-[11px] text-emerald-700">Matched (Sim)</p>
                    </div>
                    <div className="rounded-lg bg-amber-50 p-2.5 border border-amber-100">
                      <p className="font-mono text-lg font-semibold text-amber-800">
                        {lastScanResult.skippedNoConsent.length}
                      </p>
                      <p className="text-[11px] text-amber-700">No Consent</p>
                    </div>
                    <div className="rounded-lg bg-red-50 p-2.5 border border-red-100">
                      <p className="font-mono text-lg font-semibold text-red-800">
                        {lastScanResult.absentOrUnseen.length}
                      </p>
                      <p className="text-[11px] text-red-700">Absent / Unseen</p>
                    </div>
                  </div>

                  {lastScanResult.skippedNoConsent.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="font-semibold text-amber-800">
                        Skipped (Biometric Consent Not Granted)
                      </p>
                      {lastScanResult.skippedNoConsent.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between py-1.5 border-b border-slate-100"
                        >
                          <span className="text-[#0F1B33] font-medium">
                            {s.name} <span className="text-slate-400 font-mono">({s.id})</span>
                          </span>
                          <span className="text-amber-700">Manual only</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {lastScanResult.matched.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="font-semibold text-emerald-800">
                        Identified &amp; Marked Present (Simulated)
                      </p>
                      {lastScanResult.matched.slice(0, 8).map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between py-1.5 border-b border-slate-100"
                        >
                          <span className="text-[#0F1B33]">{s.name}</span>
                          <span className="font-mono text-emerald-700">{s.confidence}% sim</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* HISTORY TAB */}
      {tab === 'history' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="font-display text-base font-semibold text-[#0F1B33]">
              Attendance History
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any date to open and edit its attendance sheet.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6 text-left">Date</th>
                  <th className="py-3 px-4 text-right">Present</th>
                  <th className="py-3 px-4 text-right">Absent</th>
                  <th className="py-3 px-4 text-right">Total Marked</th>
                  <th className="py-3 px-4 text-right">Attendance %</th>
                  <th className="py-3 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {historyRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No historical attendance dates recorded yet.
                    </td>
                  </tr>
                ) : (
                  historyRows.map((row) => (
                    <tr key={row.date} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-6 font-mono text-xs font-medium text-[#0F1B33]">
                        {row.date}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                        {row.present}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-red-700">
                        {row.absent}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.total}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2.5">
                          <div className="hidden sm:block h-1.5 w-20 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#2563EB]"
                              style={{ width: `${row.rate}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs font-semibold tabular-nums text-[#0F1B33] w-9 text-right">
                            {row.rate}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDate(row.date);
                            setTab('mark');
                          }}
                          className="text-xs font-medium text-[#6D5BD0] hover:underline cursor-pointer"
                        >
                          Open Sheet
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
