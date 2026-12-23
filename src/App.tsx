import {
  AudioLines,
  BarChart3,
  Camera,
  Cpu,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AIInsightsView } from './components/AIInsightsView.tsx';
import { ArchitectureView } from './components/ArchitectureView.tsx';
import { AttendanceView } from './components/AttendanceView.tsx';
import { AudioAnalysisView } from './components/AudioAnalysisView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { EngagementView } from './components/EngagementView.tsx';
import { LoginView } from './components/LoginView.tsx';
import { ClassPulseLogo } from './components/Logo.tsx';
import { PrivacySettingsView } from './components/PrivacySettingsView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { StudentManagementView } from './components/StudentManagementView.tsx';
import { createSeedState } from './data/seedData.ts';
import { authApi, classPulseApi, setAuthToken } from './services/apiClient.ts';
import { generateExplainableInsights } from './services/insightEngine.ts';
import { clearAllLocalData, loadLocalState, saveLocalState } from './services/storage.ts';
import type {
  AttendanceStatus,
  AudioAnalysisRecord,
  AuthStatusResponse,
  AuthUser,
  ClassPulseState,
  NavRoute,
  PrivacyPreferences,
  SessionEngagement,
  StudentRecord,
  SystemOverviewInfo,
  TeachingInsight,
  UserRole,
} from './types/classpulse.ts';

const NAV_ITEMS: Array<{ id: NavRoute; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'students', label: 'Student Management', icon: Users },
  { id: 'attendance', label: 'Attendance', icon: UserCheck },
  { id: 'engagement', label: 'Engagement Analysis', icon: BarChart3 },
  { id: 'audio', label: 'Audio Analysis', icon: AudioLines },
  { id: 'insights', label: 'AI Insights', icon: Sparkles },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  { id: 'privacy', label: 'Privacy Settings', icon: ShieldCheck },
  { id: 'architecture', label: 'Architecture & Stack', icon: Cpu },
];

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [isServerConnected, setIsServerConnected] = useState(false);
  const [serverOffline, setServerOffline] = useState(false);
  const [offlineModeAccepted, setOfflineModeAccepted] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(true);

  const [systemInfo, setSystemInfo] = useState<SystemOverviewInfo>({
    storageEngine: 'Offline Cache (Browser)',
    dbPath: 'data/classpulse.sqlite',
    rawMediaStoredBytes: 0,
    geminiConfigured: false,
    connectedOnline: false,
  });

  const [state, setState] = useState<ClassPulseState>(() => loadLocalState());
  const [route, setRoute] = useState<NavRoute>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [microphoneActive, setMicrophoneActive] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Check backend SQLite & Auth readiness on boot
  useEffect(() => {
    let active = true;
    authApi
      .getStatus()
      .then((status) => {
        if (!active) return;
        setAuthStatus(status);
        setServerOffline(false);
        setSystemInfo((prev) => ({
          ...prev,
          dbPath: status.dbPath,
          geminiConfigured: status.geminiConfigured,
        }));
      })
      .catch(() => {
        if (!active) return;
        setServerOffline(true);
      })
      .finally(() => {
        if (active) setLoadingAuth(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Mirror state locally as offline-first cache whenever it updates
  useEffect(() => {
    saveLocalState(state);
  }, [state]);

  const reloadFromServer = useCallback(async () => {
    const res = await classPulseApi.fetchState();
    setState(res.state);
    setSystemInfo(res.system);
    setIsServerConnected(true);
  }, []);

  const handleAuthenticated = async (token: string, user: AuthUser) => {
    setAuthToken(token);
    setCurrentUser(user);
    setOfflineModeAccepted(false);
    try {
      await reloadFromServer();
      notify(`Signed in as ${user.name} (${user.role === 'admin' ? 'Administrator' : 'Teacher'}).`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load classroom database.');
    }
  };

  const handleEnterOfflineMode = () => {
    setOfflineModeAccepted(true);
    setIsServerConnected(false);
    setState(loadLocalState());
    notify('Entered offline browser-cache mode.');
  };

  const handleSignOut = async () => {
    if (isServerConnected) {
      await authApi.logout().catch(() => {});
    }
    setAuthToken(null);
    setCurrentUser(null);
    setIsServerConnected(false);
    setOfflineModeAccepted(false);
    setRoute('dashboard');
    authApi.getStatus().then(setAuthStatus).catch(() => {});
  };

  // Merge Gemini AI insights (persisted in SQLite) with deterministic local rule insights
  const combinedInsights = useMemo(() => {
    const localRules = generateExplainableInsights({
      students: state.students,
      attendance: state.attendance,
      sessions: state.sessions,
      acknowledgedIds: state.acknowledgedInsightIds,
      dismissedIds: state.dismissedInsightIds,
    }).map((item) => ({ ...item, source: 'local-rule' as const }));

    const geminiItems = (state.aiInsights ?? []).map((item) => ({
      ...item,
      source: item.source ?? ('gemini-ai' as const),
    }));

    return [...geminiItems, ...localRules];
  }, [
    state.students,
    state.attendance,
    state.sessions,
    state.aiInsights,
    state.acknowledgedInsightIds,
    state.dismissedInsightIds,
  ]);

  const handleNavigate = (next: NavRoute) => {
    setRoute(next);
    setMobileMenuOpen(false);
  };

  // ── Mutations (Server SQLite primary, Offline local cache fallback) ─────────
  const handleAddStudent = async (student: StudentRecord) => {
    if (isServerConnected) {
      try {
        await classPulseApi.addStudent(student);
        await reloadFromServer();
        notify(`Enrolled ${student.name} (${student.id}) in SQLite.`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to enroll student.');
      }
      return;
    }
    setState((prev) => ({ ...prev, students: [...prev.students, student] }));
    notify(`Enrolled ${student.name} locally.`);
  };

  const handleUpdateStudent = async (oldId: string, updated: StudentRecord) => {
    if (isServerConnected) {
      try {
        await classPulseApi.updateStudent(oldId, updated);
        await reloadFromServer();
        notify(`Updated student record for ${updated.name}.`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to update student.');
      }
      return;
    }
    setState((prev) => {
      const nextStudents = prev.students.map((s) => (s.id === oldId ? updated : s));
      const nextAttendance = { ...prev.attendance };
      if (oldId !== updated.id) {
        Object.keys(nextAttendance).forEach((date) => {
          const day = { ...nextAttendance[date] };
          if (day[oldId] !== undefined) {
            day[updated.id] = day[oldId];
            delete day[oldId];
            nextAttendance[date] = day;
          }
        });
      }
      return { ...prev, students: nextStudents, attendance: nextAttendance };
    });
    notify(`Updated student record for ${updated.name}.`);
  };

  const handleToggleConsent = async (id: string, consent: boolean) => {
    if (isServerConnected) {
      try {
        await classPulseApi.updateStudentConsent(id, consent);
        await reloadFromServer();
        notify(
          consent
            ? `Biometric consent granted for ${id}.`
            : `Biometric consent revoked for ${id}; switched to manual-only.`
        );
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to update consent.');
      }
      return;
    }
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === id ? { ...s, biometricConsent: consent, consentUpdatedAt: new Date().toISOString().slice(0, 10) } : s
      ),
    }));
    notify(consent ? `Biometric consent granted for ${id}.` : `Biometric consent revoked for ${id}.`);
  };

  const handleDeleteStudent = async (id: string) => {
    if (isServerConnected) {
      try {
        await classPulseApi.deleteStudent(id);
        await reloadFromServer();
        notify(`Removed student ${id} from SQLite.`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to remove student.');
      }
      return;
    }
    setState((prev) => {
      const nextAttendance = { ...prev.attendance };
      Object.keys(nextAttendance).forEach((date) => {
        if (nextAttendance[date]?.[id] !== undefined) {
          const day = { ...nextAttendance[date] };
          delete day[id];
          nextAttendance[date] = day;
        }
      });
      return {
        ...prev,
        students: prev.students.filter((s) => s.id !== id),
        attendance: nextAttendance,
      };
    });
    notify(`Removed student ${id} locally.`);
  };

  const handleSetAttendance = async (date: string, studentId: string, status: AttendanceStatus) => {
    if (isServerConnected) {
      try {
        const res = await classPulseApi.setAttendance(date, studentId, status, 'manual', null);
        setState((prev) => ({
          ...prev,
          attendance: {
            ...prev.attendance,
            [date]: { ...(prev.attendance[date] ?? {}), [studentId]: status },
          },
          attendanceMeta: {
            ...(prev.attendanceMeta ?? {}),
            [date]: { ...(prev.attendanceMeta?.[date] ?? {}), [studentId]: res.meta },
          },
        }));
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to update attendance.');
      }
      return;
    }
    setState((prev) => ({
      ...prev,
      attendance: {
        ...prev.attendance,
        [date]: { ...(prev.attendance[date] ?? {}), [studentId]: status },
      },
      attendanceMeta: {
        ...(prev.attendanceMeta ?? {}),
        [date]: {
          ...(prev.attendanceMeta?.[date] ?? {}),
          [studentId]: { status, method: 'manual', updatedAt: new Date().toISOString() },
        },
      },
    }));
  };

  const handleMarkAll = async (date: string, status: AttendanceStatus, section?: string) => {
    if (isServerConnected) {
      try {
        await classPulseApi.markAllAttendance(date, status, section);
        await reloadFromServer();
        notify(`Marked ${section ?? 'all'} students as ${status} for ${date}.`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to bulk update attendance.');
      }
      return;
    }
    setState((prev) => {
      const day = { ...(prev.attendance[date] ?? {}) };
      prev.students.forEach((s) => {
        if (!section || s.section === section) day[s.id] = status;
      });
      return { ...prev, attendance: { ...prev.attendance, [date]: day } };
    });
    notify(`Marked ${section ?? 'all'} students as ${status} for ${date}.`);
  };

  const handleRunSimulatedRecognition = async (date: string, section?: string) => {
    if (isServerConnected) {
      const res = await classPulseApi.simulateRecognition(date, section);
      await reloadFromServer();
      notify(
        `Simulated scan finished: ${res.matched.length} matched, ${res.skippedNoConsent.length} skipped (no consent).`
      );
      return res;
    }
    // Offline local simulation with strict consent gate
    const target = section ? state.students.filter((s) => s.section === section) : state.students;
    const matched: Array<{ id: string; name: string; section: string; confidence: number }> = [];
    const skippedNoConsent: Array<{ id: string; name: string; section: string }> = [];
    const absentOrUnseen: Array<{ id: string; name: string; section: string }> = [];

    const dayUpdates: Record<string, AttendanceStatus> = {};
    const metaUpdates: Record<string, { status: AttendanceStatus; method: 'simulated-recognition'; confidence: number | null }> = {};

    target.forEach((student, idx) => {
      if (!student.biometricConsent) {
        skippedNoConsent.push({ id: student.id, name: student.name, section: student.section });
        return;
      }
      const detected = (idx + date.charCodeAt(date.length - 1)) % 8 !== 0;
      if (detected) {
        const confidence = Number((90.5 + ((idx * 17) % 85) / 10).toFixed(1));
        matched.push({ id: student.id, name: student.name, section: student.section, confidence });
        dayUpdates[student.id] = 'present';
        metaUpdates[student.id] = { status: 'present', method: 'simulated-recognition', confidence };
      } else {
        absentOrUnseen.push({ id: student.id, name: student.name, section: student.section });
        dayUpdates[student.id] = 'absent';
        metaUpdates[student.id] = { status: 'absent', method: 'simulated-recognition', confidence: null };
      }
    });

    setState((prev) => ({
      ...prev,
      attendance: {
        ...prev.attendance,
        [date]: { ...(prev.attendance[date] ?? {}), ...dayUpdates },
      },
      attendanceMeta: {
        ...(prev.attendanceMeta ?? {}),
        [date]: { ...(prev.attendanceMeta?.[date] ?? {}), ...metaUpdates },
      },
    }));

    notify(
      `Offline simulated scan: ${matched.length} matched, ${skippedNoConsent.length} skipped (no consent).`
    );
    return { matched, skippedNoConsent, absentOrUnseen };
  };

  const handleAddSimulatedSession = async (session: SessionEngagement) => {
    if (isServerConnected) {
      try {
        await classPulseApi.addSession(session);
        await reloadFromServer();
        notify(`Saved simulated demo session "${session.topic}" to SQLite.`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to save session.');
      }
      return;
    }
    setState((prev) => ({ ...prev, sessions: [...prev.sessions, session] }));
    notify(`Added simulated demo session "${session.topic}".`);
  };

  const handleAddAudioAnalysis = async (record: AudioAnalysisRecord) => {
    if (isServerConnected) {
      try {
        await classPulseApi.addAudio(record);
        await reloadFromServer();
        notify(`Saved amplitude summary: ${record.title} (0 B raw audio stored).`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to save audio summary.');
      }
      return;
    }
    setState((prev) => ({ ...prev, audioAnalyses: [record, ...prev.audioAnalyses] }));
    notify(`Saved local audio summary: ${record.title}.`);
  };

  const handleDeleteAudioAnalysis = async (id: string) => {
    if (isServerConnected) {
      try {
        await classPulseApi.deleteAudio(id);
        await reloadFromServer();
        notify('Deleted audio summary from SQLite.');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to delete summary.');
      }
      return;
    }
    setState((prev) => ({
      ...prev,
      audioAnalyses: prev.audioAnalyses.filter((a) => a.id !== id),
    }));
    notify('Deleted local audio summary.');
  };

  const handleAcknowledgeInsight = async (id: string) => {
    if (isServerConnected) {
      await classPulseApi.updateInsightStatus(id, 'acknowledged').catch(() => {});
      await reloadFromServer().catch(() => {});
    } else {
      setState((prev) => ({
        ...prev,
        aiInsights: (prev.aiInsights ?? []).map((i) => (i.id === id ? { ...i, status: 'acknowledged' } : i)),
        acknowledgedInsightIds: Array.from(new Set([...prev.acknowledgedInsightIds, id])),
        dismissedInsightIds: prev.dismissedInsightIds.filter((x) => x !== id),
      }));
    }
    notify('Insight acknowledged.');
  };

  const handleDismissInsight = async (id: string) => {
    if (isServerConnected) {
      await classPulseApi.updateInsightStatus(id, 'dismissed').catch(() => {});
      await reloadFromServer().catch(() => {});
    } else {
      setState((prev) => ({
        ...prev,
        aiInsights: (prev.aiInsights ?? []).map((i) => (i.id === id ? { ...i, status: 'dismissed' } : i)),
        dismissedInsightIds: Array.from(new Set([...prev.dismissedInsightIds, id])),
        acknowledgedInsightIds: prev.acknowledgedInsightIds.filter((x) => x !== id),
      }));
    }
    notify('Insight dismissed.');
  };

  const handleRestoreInsights = async () => {
    if (isServerConnected) {
      await classPulseApi.restoreInsights().catch(() => {});
      await reloadFromServer().catch(() => {});
    } else {
      setState((prev) => ({
        ...prev,
        aiInsights: (prev.aiInsights ?? []).map((i) => ({ ...i, status: 'active' })),
        acknowledgedInsightIds: [],
        dismissedInsightIds: [],
      }));
    }
    notify('Restored all teaching insights.');
  };

  const handleGeminiInsightsGenerated = (items: TeachingInsight[]) => {
    setState((prev) => ({
      ...prev,
      aiInsights: [...items, ...(prev.aiInsights ?? [])],
    }));
    notify(`Generated ${items.length} Gemini teaching insights from anonymized metrics.`);
  };

  const handleChangeRole = (role: UserRole) => {
    if (isServerConnected) return; // Server RBAC cannot be overridden client-side
    setState((prev) => ({ ...prev, role }));
    notify(`Switched offline preview role to ${role === 'admin' ? 'Administrator' : 'Teacher'}.`);
  };

  const handleUpdatePrivacy = async (partial: Partial<PrivacyPreferences>) => {
    if (isServerConnected) {
      try {
        const res = await classPulseApi.updatePrivacy(partial);
        setState((prev) => ({ ...prev, privacy: res.privacy }));
        notify('Updated privacy preferences in SQLite.');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to update privacy settings.');
      }
      return;
    }
    setState((prev) => ({
      ...prev,
      privacy: { ...prev.privacy, ...partial },
    }));
    notify('Updated local privacy preferences.');
  };

  const handleClearAttendance = async () => {
    if (isServerConnected) {
      await classPulseApi.clearAttendance().catch(() => {});
      await reloadFromServer().catch(() => {});
    } else {
      setState((prev) => ({ ...prev, attendance: {}, attendanceMeta: {} }));
    }
    notify('Cleared attendance history.');
  };

  const handleClearAudioAnalyses = async () => {
    if (isServerConnected) {
      await classPulseApi.clearAudio().catch(() => {});
      await reloadFromServer().catch(() => {});
    } else {
      setState((prev) => ({ ...prev, audioAnalyses: [] }));
    }
    notify('Cleared audio summaries.');
  };

  const handleResetSampleData = async () => {
    if (isServerConnected) {
      await classPulseApi.resetSampleData().catch(() => {});
      await reloadFromServer().catch(() => {});
    } else {
      setState(createSeedState());
    }
    notify('Restored sample demonstration classroom dataset.');
  };

  const handleDeleteAllData = async () => {
    if (isServerConnected) {
      try {
        await classPulseApi.wipeAllData();
        await reloadFromServer();
        notify('All classroom records permanently wiped from SQLite.');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Administrator role required.');
      }
      return;
    }
    clearAllLocalData();
    setState((prev) => ({
      ...createSeedState(),
      students: [],
      attendance: {},
      attendanceMeta: {},
      sessions: [],
      audioAnalyses: [],
      aiInsights: [],
      dismissedInsightIds: [],
      acknowledgedInsightIds: [],
      role: prev.role,
      privacy: prev.privacy,
      lastUpdated: new Date().toISOString(),
    }));
    notify('All local browser records permanently deleted.');
  };

  // Boot loading screen
  if (loadingAuth) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F4F6FB] text-[#0F1B33] gap-3">
        <ClassPulseLogo size={42} />
        <p className="font-display text-sm font-semibold">Loading ClassPulse AI...</p>
      </div>
    );
  }

  // Show Login Gate until authenticated (or explicitly entered offline browser fallback)
  if (!currentUser && !offlineModeAccepted) {
    return (
      <LoginView
        authStatus={authStatus}
        onAuthenticated={handleAuthenticated}
        onEnterOfflineMode={handleEnterOfflineMode}
        serverOffline={serverOffline}
      />
    );
  }

  const activeNav = NAV_ITEMS.find((n) => n.id === route) ?? NAV_ITEMS[0];

  const renderSidebarNav = () => (
    <nav className="flex-1 overflow-y-auto navy-scroll px-3 py-5 space-y-1" aria-label="Sidebar navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = route === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleNavigate(item.id)}
            className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isActive
                ? 'bg-[#6D5BD0] text-white'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F6FB] text-[#0F1B33]">
      {/* Desktop Navy Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col bg-[#0F1B33] text-white sticky top-0 h-screen">
        <div className="flex h-16 items-center gap-3 px-5 border-b border-white/10">
          <ClassPulseLogo size={34} />
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            ClassPulse AI
          </button>
        </div>

        {renderSidebarNav()}

        <div className="border-t border-white/10 px-5 py-4 text-xs text-slate-300 space-y-2.5">
          <div>
            <p className="font-semibold text-white truncate">
              {currentUser?.name ?? state.privacy.instructorLabel}
            </p>
            <p className="text-slate-400">
              {state.role === 'admin' ? 'Administrator' : 'Teacher'} ·{' '}
              {isServerConnected ? 'SQLite Local' : 'Offline Cache'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile / Tablet Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0A1324]/60 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative flex w-64 max-w-[82vw] flex-col bg-[#0F1B33] text-white shadow-2xl">
            <div className="flex h-16 items-center justify-between px-5 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <ClassPulseLogo size={30} />
                <span className="font-display text-base font-bold text-white whitespace-nowrap">
                  ClassPulse AI
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderSidebarNav()}
            <div className="border-t border-white/10 px-5 py-4 text-xs">
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 text-slate-200 hover:text-white cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean 3-zone Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 backdrop-blur-sm px-4 sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400">ClassPulse AI</span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <h1 className="font-display font-semibold text-[#0F1B33] truncate">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden md:inline text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
              {state.role === 'admin' ? 'Administrator' : 'Teacher'} ·{' '}
              {isServerConnected ? 'SQLite' : 'Offline'}
            </span>
            <button
              type="button"
              onClick={() => handleNavigate('attendance')}
              className="rounded-lg bg-[#0F1B33] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172747] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Mark Attendance
            </button>
          </div>
        </header>

        {/* Explicit Active Camera / Microphone Banner (only shown when actually active) */}
        {(cameraActive || microphoneActive) && (
          <div
            role="status"
            aria-live="polite"
            className="bg-red-700 text-white px-4 sm:px-8 py-2 text-xs font-medium flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-3">
              {cameraActive && (
                <span className="inline-flex items-center gap-1.5">
                  <Camera className="h-3.5 w-3.5" />
                  Camera preview active locally (no recording or upload)
                </span>
              )}
              {microphoneActive && (
                <span className="inline-flex items-center gap-1.5">
                  <Mic className="h-3.5 w-3.5" />
                  Microphone active locally (in-browser DSP only)
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => handleNavigate(cameraActive ? 'attendance' : 'audio')}
              className="underline hover:text-red-100 cursor-pointer whitespace-nowrap"
            >
              Manage Sensor
            </button>
          </div>
        )}

        {/* Main View Area */}
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {route === 'dashboard' && (
            <DashboardView
              students={state.students}
              attendance={state.attendance}
              sessions={state.sessions}
              insights={combinedInsights}
              classLabel={state.privacy.classLabel}
              onNavigate={handleNavigate}
            />
          )}

          {route === 'students' && (
            <StudentManagementView
              students={state.students}
              attendance={state.attendance}
              role={state.role}
              requireDeleteConfirmation={state.privacy.requireDeleteConfirmation}
              onAddStudent={handleAddStudent}
              onUpdateStudent={handleUpdateStudent}
              onDeleteStudent={handleDeleteStudent}
              onToggleConsent={handleToggleConsent}
            />
          )}

          {route === 'attendance' && (
            <AttendanceView
              students={state.students}
              attendance={state.attendance}
              attendanceMeta={state.attendanceMeta}
              allowLocalCameraPreview={state.privacy.allowLocalCameraPreview}
              onSetAttendance={handleSetAttendance}
              onMarkAll={handleMarkAll}
              onRunSimulatedRecognition={handleRunSimulatedRecognition}
              onCameraActiveChange={setCameraActive}
            />
          )}

          {route === 'engagement' && (
            <EngagementView
              sessions={state.sessions}
              onAddSimulatedSession={handleAddSimulatedSession}
            />
          )}

          {route === 'audio' && (
            <AudioAnalysisView
              audioAnalyses={state.audioAnalyses}
              allowLocalMicrophone={state.privacy.allowLocalMicrophone}
              onAddAnalysis={handleAddAudioAnalysis}
              onDeleteAnalysis={handleDeleteAudioAnalysis}
              onMicrophoneActiveChange={setMicrophoneActive}
            />
          )}

          {route === 'insights' && (
            <AIInsightsView
              insights={combinedInsights}
              offlineModeStrict={state.privacy.offlineModeStrict}
              isServerConnected={isServerConnected}
              geminiConfigured={systemInfo.geminiConfigured}
              onAcknowledge={handleAcknowledgeInsight}
              onDismiss={handleDismissInsight}
              onRestoreAll={handleRestoreInsights}
              onGeminiInsightsGenerated={handleGeminiInsightsGenerated}
            />
          )}

          {route === 'reports' && (
            <ReportsView
              students={state.students}
              attendance={state.attendance}
              sessions={state.sessions}
              onNotify={notify}
            />
          )}

          {route === 'privacy' && (
            <PrivacySettingsView
              state={state}
              currentUser={currentUser}
              isServerConnected={isServerConnected}
              dbPath={systemInfo.dbPath}
              cameraActive={cameraActive}
              microphoneActive={microphoneActive}
              onChangeRole={handleChangeRole}
              onUpdatePrivacy={handleUpdatePrivacy}
              onClearAttendance={handleClearAttendance}
              onClearAudioAnalyses={handleClearAudioAnalyses}
              onResetSampleData={handleResetSampleData}
              onDeleteAllData={handleDeleteAllData}
            />
          )}

          {route === 'architecture' && (
            <ArchitectureView
              dbPath={systemInfo.dbPath}
              geminiConfigured={systemInfo.geminiConfigured}
            />
          )}
        </main>
      </div>

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 rounded-lg bg-[#0F1B33] text-white px-4 py-2.5 text-xs font-medium shadow-lg border border-white/10 max-w-sm"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
