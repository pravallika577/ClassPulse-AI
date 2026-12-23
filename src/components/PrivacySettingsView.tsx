import {
  Camera,
  Database,
  Download,
  Lock,
  Mic,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { classPulseApi } from '../services/apiClient.ts';
import { downloadJSONBackup, formatBytes, getStorageUsageBytes } from '../services/storage.ts';
import type {
  AuditLogEntry,
  AuthUser,
  ClassPulseState,
  PrivacyPreferences,
  UserRole,
} from '../types/classpulse.ts';

interface PrivacySettingsViewProps {
  state: ClassPulseState;
  currentUser: AuthUser | null;
  isServerConnected: boolean;
  dbPath: string;
  cameraActive: boolean;
  microphoneActive: boolean;
  onChangeRole: (role: UserRole) => void;
  onUpdatePrivacy: (partial: Partial<PrivacyPreferences>) => void;
  onClearAttendance: () => void;
  onClearAudioAnalyses: () => void;
  onResetSampleData: () => void;
  onDeleteAllData: () => void;
}

export function PrivacySettingsView({
  state,
  currentUser,
  isServerConnected,
  dbPath,
  cameraActive,
  microphoneActive,
  onChangeRole,
  onUpdatePrivacy,
  onClearAttendance,
  onClearAudioAnalyses,
  onResetSampleData,
  onDeleteAllData,
}: PrivacySettingsViewProps) {
  const [confirmAction, setConfirmAction] = useState<
    null | 'attendance' | 'audio' | 'reset' | 'wipe'
  >(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [usersList, setUsersList] = useState<AuthUser[]>([]);

  const storage = getStorageUsageBytes();
  const isAdmin = state.role === 'admin';
  const consentedCount = state.students.filter((s) => s.biometricConsent).length;

  useEffect(() => {
    if (!isServerConnected) return;
    classPulseApi
      .getAuditLogs()
      .then((res) => setAuditLogs(res.logs))
      .catch(() => {});
    if (isAdmin) {
      classPulseApi
        .getUsers()
        .then((res) => setUsersList(res.users))
        .catch(() => {});
    }
  }, [isServerConnected, isAdmin, state.lastUpdated]);

  const handleTrigger = (action: 'attendance' | 'audio' | 'reset' | 'wipe') => {
    if (action === 'wipe' && !isAdmin) return;
    if (!state.privacy.requireDeleteConfirmation) {
      executeAction(action);
      return;
    }
    setConfirmAction(action);
  };

  const executeAction = (action: 'attendance' | 'audio' | 'reset' | 'wipe') => {
    if (action === 'attendance') onClearAttendance();
    else if (action === 'audio') onClearAudioAnalyses();
    else if (action === 'reset') onResetSampleData();
    else if (action === 'wipe') onDeleteAllData();
    setConfirmAction(null);
  };

  return (
    <div className="space-y-6 animate-view-in">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-[#6D5BD0] mb-1">
            Offline-First · Consent, Security &amp; Audit Governance
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1B33]">
            Privacy &amp; Security Settings
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Control offline strictness, biometric consent coverage, role-based access permissions, sensor access, and retention policies.
          </p>
        </div>

        <button
          type="button"
          onClick={() => downloadJSONBackup(state)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-[#0F1B33] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-4 w-4 text-slate-500" />
          Export Local Backup
        </button>
      </div>

      {/* Role-Based Access & Live Sensor Status */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0F1B33]">
                Role-Based Access Control (RBAC)
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {isServerConnected && currentUser
                  ? `Authenticated as ${currentUser.name} (${currentUser.email}) — enforced by SQLite server.`
                  : 'Offline mode: toggle preview role locally.'}
              </p>
            </div>
            <Lock className="h-4 w-4 text-[#6D5BD0] shrink-0 mt-1" />
          </div>

          {!isServerConnected ? (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onChangeRole('teacher')}
                className={`rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                  state.role === 'teacher'
                    ? 'border-[#6D5BD0] bg-[#F5F3FE]'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <p className="text-sm font-semibold text-[#0F1B33]">Teacher</p>
                <p className="mt-1 text-xs text-slate-600">
                  Attendance, analytics, reports, student roster.
                </p>
              </button>
              <button
                type="button"
                onClick={() => onChangeRole('admin')}
                className={`rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                  state.role === 'admin'
                    ? 'border-[#0F1B33] bg-[#0F1B33] text-white'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <p className="text-sm font-semibold">Administrator</p>
                <p className={`mt-1 text-xs ${state.role === 'admin' ? 'text-slate-200' : 'text-slate-600'}`}>
                  Full access including retention &amp; data wipe.
                </p>
              </button>
            </div>
          ) : (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex items-center justify-between text-xs">
              <div>
                <p className="font-semibold text-[#0F1B33]">
                  Active Verified Role: {isAdmin ? 'Administrator' : 'Teacher'}
                </p>
                <p className="text-slate-500 mt-0.5">
                  Server-verified Bearer session held in memory only.
                </p>
              </div>
              <span
                className={`font-semibold px-2.5 py-1 rounded-md ${
                  isAdmin ? 'bg-[#0F1B33] text-white' : 'bg-[#ECE8FC] text-[#5B48C4]'
                }`}
              >
                {isAdmin ? 'ADMIN' : 'TEACHER'}
              </span>
            </div>
          )}

          <div className="border-t border-slate-100 pt-4 text-xs text-slate-600 space-y-2">
            <div className="flex justify-between">
              <span>Attendance &amp; Student Roster</span>
              <span className="font-medium text-emerald-700">Teacher &amp; Admin</span>
            </div>
            <div className="flex justify-between">
              <span>Biometric Consent Toggle</span>
              <span className="font-medium text-emerald-700">Teacher &amp; Admin</span>
            </div>
            <div className="flex justify-between">
              <span>Retention Policy &amp; Permanent Wipe</span>
              <span className="font-medium text-[#5B48C4]">Admin Only</span>
            </div>
            <div className="flex justify-between">
              <span>User Account Directory</span>
              <span className="font-medium text-[#5B48C4]">Admin Only</span>
            </div>
          </div>
        </section>

        {/* Active Sensor Status & Controls */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0F1B33]">
                Camera, Microphone &amp; Consent Safeguards
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Student images and raw audio recordings are never stored (0 bytes retained).
              </p>
            </div>
            <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0 mt-1" />
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center gap-1.5 font-semibold text-[#0F1B33]">
                <Camera className="h-3.5 w-3.5" />
                Camera
              </div>
              <p className={`mt-1 font-medium ${cameraActive ? 'text-red-700' : 'text-emerald-700'}`}>
                {cameraActive ? 'Live Preview' : 'Off'}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center gap-1.5 font-semibold text-[#0F1B33]">
                <Mic className="h-3.5 w-3.5" />
                Mic
              </div>
              <p className={`mt-1 font-medium ${microphoneActive ? 'text-red-700' : 'text-emerald-700'}`}>
                {microphoneActive ? 'Live DSP' : 'Off'}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center gap-1.5 font-semibold text-[#0F1B33]">
                <Users className="h-3.5 w-3.5" />
                Consented
              </div>
              <p className="mt-1 font-mono font-semibold text-[#2563EB]">
                {consentedCount}/{state.students.length}
              </p>
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-4 text-sm">
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <span className="font-medium text-[#0F1B33] block text-xs sm:text-sm">
                  Strict Offline Processing Mode
                </span>
                <span className="text-xs text-slate-500">
                  Blocks outbound Gemini API calls unless explicitly permitted per request.
                </span>
              </div>
              <input
                type="checkbox"
                checked={state.privacy.offlineModeStrict}
                onChange={(e) => onUpdatePrivacy({ offlineModeStrict: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-[#6D5BD0] focus:ring-[#6D5BD0]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <span className="font-medium text-[#0F1B33] block text-xs sm:text-sm">
                  Allow local camera framing preview
                </span>
                <span className="text-xs text-slate-500">
                  Enables webcam view inside Auto Scan (Demo). Zero frames leave browser.
                </span>
              </div>
              <input
                type="checkbox"
                checked={state.privacy.allowLocalCameraPreview}
                onChange={(e) => onUpdatePrivacy({ allowLocalCameraPreview: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-[#6D5BD0] focus:ring-[#6D5BD0]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <span className="font-medium text-[#0F1B33] block text-xs sm:text-sm">
                  Allow local microphone DSP analysis
                </span>
                <span className="text-xs text-slate-500">
                  Computes amplitude bars only in Audio Analysis; discards audio on stop.
                </span>
              </div>
              <input
                type="checkbox"
                checked={state.privacy.allowLocalMicrophone}
                onChange={(e) => onUpdatePrivacy({ allowLocalMicrophone: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-[#6D5BD0] focus:ring-[#6D5BD0]"
              />
            </label>
          </div>
        </section>
      </div>

      {/* Offline Storage Inspector & Workspace Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0F1B33]">
              Local Database &amp; Cache Inspector
            </h3>
            <Database className="h-4 w-4 text-[#2563EB]" />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="border-t border-slate-200 pt-2">
              <span className="text-xs text-slate-500 block">Primary DB</span>
              <span className="font-mono text-xs font-semibold text-emerald-700">
                {isServerConnected ? 'SQLite' : 'Cache'}
              </span>
            </div>
            <div className="border-t border-slate-200 pt-2">
              <span className="text-xs text-slate-500 block">Raw Media</span>
              <span className="font-mono text-sm font-semibold text-[#0F1B33] tabular-nums">
                0 B
              </span>
            </div>
            <div className="border-t border-slate-200 pt-2">
              <span className="text-xs text-slate-500 block">Offline Cache</span>
              <span className="font-mono text-sm font-semibold text-[#0F1B33] tabular-nums">
                {formatBytes(storage.usedBytes)}
              </span>
            </div>
            <div className="border-t border-slate-200 pt-2">
              <span className="text-xs text-slate-500 block">Students</span>
              <span className="font-mono text-sm font-semibold text-[#0F1B33] tabular-nums">
                {state.students.length}
              </span>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Active database: <code className="font-mono text-[#0F1B33]">{dbPath}</code>. All SQL operations use parameterized queries. A mirrored browser cache preserves offline continuity.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#0F1B33]">
            Workspace &amp; Retention Policy
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600">Class Label</span>
              <input
                type="text"
                value={state.privacy.classLabel}
                onChange={(e) => onUpdatePrivacy({ classLabel: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0F1B33] focus:border-[#6D5BD0] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600">Instructor Display Label</span>
              <input
                type="text"
                value={state.privacy.instructorLabel}
                onChange={(e) => onUpdatePrivacy({ instructorLabel: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0F1B33] focus:border-[#6D5BD0] focus:outline-none"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 text-xs">
            <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={state.privacy.requireDeleteConfirmation}
                onChange={(e) => onUpdatePrivacy({ requireDeleteConfirmation: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-[#6D5BD0] focus:ring-[#6D5BD0]"
              />
              Confirm before deleting records
            </label>

            <label className="inline-flex items-center gap-2 text-slate-700">
              <span>Retention policy:</span>
              <select
                value={state.privacy.retentionDays}
                disabled={!isAdmin}
                onChange={(e) => onUpdatePrivacy({ retentionDays: Number(e.target.value) })}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-mono text-[#0F1B33] disabled:opacity-50"
              >
                <option value={30}>30 days</option>
                <option value={90}>90 days</option>
                <option value={180}>180 days</option>
                <option value={365}>365 days</option>
              </select>
            </label>
          </div>
        </section>
      </div>

      {/* Admin Users Directory (only when Admin & online) */}
      {isAdmin && isServerConnected && usersList.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="font-display text-base font-semibold text-[#0F1B33]">
              Authorized Accounts (Admin View)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Stored in SQLite with scrypt-salted password hashes
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 font-medium text-slate-500">
                  <th className="py-2.5 px-6 text-left">Name</th>
                  <th className="py-2.5 px-4 text-left">Email</th>
                  <th className="py-2.5 px-4 text-left">Role</th>
                  <th className="py-2.5 px-6 text-right">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usersList.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-6 font-medium text-[#0F1B33]">{u.name}</td>
                    <td className="py-3 px-4 text-slate-600">{u.email}</td>
                    <td className="py-3 px-4 font-semibold uppercase text-[#5B48C4]">{u.role}</td>
                    <td className="py-3 px-6 text-right font-mono text-slate-500">
                      {u.createdAt.slice(0, 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Privacy & Security Audit Log */}
      {isServerConnected && auditLogs.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="font-display text-base font-semibold text-[#0F1B33]">
              SQLite Privacy &amp; Consent Audit Log
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Every recognition scan, consent update, and data action verifies 0 bytes raw media stored
            </p>
          </div>
          <div className="overflow-x-auto max-h-64 overflow-y-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 font-medium text-slate-500 sticky top-0">
                  <th className="py-2.5 px-6 text-left">Timestamp</th>
                  <th className="py-2.5 px-4 text-left">Action</th>
                  <th className="py-2.5 px-4 text-left">Actor</th>
                  <th className="py-2.5 px-4 text-left">Details</th>
                  <th className="py-2.5 px-6 text-right">Media Bytes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2.5 px-6 font-mono text-slate-500 whitespace-nowrap">
                      {new Date(entry.timestamp).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-[#0F1B33] whitespace-nowrap">
                      {entry.action}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                      {entry.actorEmail}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{entry.details}</td>
                    <td className="py-2.5 px-6 text-right font-mono text-emerald-700 font-semibold">
                      {entry.mediaStoredBytes} B
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Data Deletion Controls */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div>
          <h3 className="font-display text-base font-semibold text-[#0F1B33]">
            Data Deletion Controls
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Selectively clear datasets or restore the demonstration roster. Permanent wipe requires Administrator role.
          </p>
        </div>

        {confirmAction && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-xs sm:text-sm text-red-900">
              {confirmAction === 'attendance' && 'Clear all date-wise attendance history from SQLite and local cache?'}
              {confirmAction === 'audio' && 'Delete all saved audio analysis summaries?'}
              {confirmAction === 'reset' && 'Reset all records back to the original sample demonstration dataset?'}
              {confirmAction === 'wipe' && 'Permanently delete ALL students, attendance records, sessions, insights, and audio summaries?'}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => executeAction(confirmAction)}
                className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800 cursor-pointer"
              >
                Confirm
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => handleTrigger('attendance')}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-[#0F1B33] hover:bg-slate-50 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5 text-slate-500" />
            Clear Attendance History
          </button>

          <button
            type="button"
            onClick={() => handleTrigger('audio')}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-[#0F1B33] hover:bg-slate-50 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5 text-slate-500" />
            Clear Audio Summaries
          </button>

          <button
            type="button"
            onClick={() => handleTrigger('reset')}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#D8D1F8] bg-[#F5F3FE] px-4 py-2.5 text-xs font-medium text-[#5B48C4] hover:bg-[#ECE8FC] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restore Sample Data
          </button>

          <button
            type="button"
            onClick={() => handleTrigger('wipe')}
            disabled={!isAdmin}
            title={isAdmin ? 'Delete all records' : 'Administrator role required'}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800 hover:bg-red-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {isAdmin ? 'Delete All Data' : 'Wipe Locked (Admin Only)'}
          </button>
        </div>
      </section>
    </div>
  );
}
