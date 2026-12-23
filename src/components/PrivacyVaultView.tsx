import { Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../lib/api.ts';
import type { Course, PrivacyAuditEntry, PrivacyStatus, SessionRecord } from '../types.ts';

const PRIVACY_IMAGE = '/src/assets/images/privacy_edge_diagram_1798001683176.jpg';

interface PrivacyVaultViewProps {
  courses: Course[];
  sessions: SessionRecord[];
  onRefreshAll: () => Promise<void>;
}

export function PrivacyVaultView({ courses, sessions, onRefreshAll }: PrivacyVaultViewProps) {
  const [status, setStatus] = useState<PrivacyStatus | null>(null);
  const [auditLog, setAuditLog] = useState<PrivacyAuditEntry[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [courseCode, setCourseCode] = useState('');
  const [courseTitle, setCourseTitle] = useState('');
  const [courseInstructor, setCourseInstructor] = useState('');
  const [courseTarget, setCourseTarget] = useState(80);

  const loadPrivacy = async () => {
    try {
      const [s, a] = await Promise.all([api.getPrivacyStatus(), api.getPrivacyAudit()]);
      setStatus(s);
      setAuditLog(a.auditLog);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load privacy vault.');
    }
  };

  useEffect(() => {
    loadPrivacy();
  }, []);

  const handleSavePolicy = async (patch: Parameters<typeof api.updatePrivacySettings>[0]) => {
    setError(null);
    try {
      await api.updatePrivacySettings(patch);
      setMessage('Privacy policy saved and recorded in audit trail.');
      await loadPrivacy();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save privacy settings.');
    }
  };

  const handleTestRedaction = async () => {
    const targetSessionId = sessions[0]?.id;
    if (!targetSessionId) return;
    setError(null);
    try {
      const res = await api.postTelemetry(targetSessionId, {
        engagement: 82,
        attention: 80,
        motionEnergy: 42,
        raw_frame: 'data:image/jpeg;base64,/9j/FAKE_TEST_BYTES',
        raw_audio: 'PCM_SAMPLE_BLOCK',
      });
      setMessage(
        `Redaction test verified: stripped [${res.redactedKeys.join(', ')}] before persistence.`
      );
      await loadPrivacy();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Redaction test failed.');
    }
  };

  const handlePurge = async () => {
    setError(null);
    try {
      const res = await api.purgeTelemetry();
      setMessage(`Retention purge finished: ${res.purgedCount} expired frames removed, ${res.remainingCount} retained.`);
      await loadPrivacy();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Purge failed.');
    }
  };

  const handleAddCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseCode.trim() || !courseTitle.trim()) return;
    setError(null);
    try {
      await api.createCourse({
        code: courseCode,
        title: courseTitle,
        instructor: courseInstructor || 'Faculty',
        room: 'Hall A-102',
        targetEngagement: courseTarget,
        schedule: 'Tue / Thu · 11:00 AM',
      });
      setCourseCode('');
      setCourseTitle('');
      setCourseInstructor('');
      setMessage('Course added to local catalog.');
      await onRefreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create course.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-neutral-900 dark:text-neutral-50">
            Privacy Vault &amp; Architecture
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Hard-locked media redaction middleware, k-anonymity controls, immutable audit trail, and course catalog.
          </p>
        </div>
        <button
          type="button"
          onClick={handleTestRedaction}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Test Media Redaction
        </button>
      </div>

      {message && (
        <div className="rounded-lg border border-teal-200 dark:border-teal-900 bg-teal-50 dark:bg-teal-950/40 px-4 py-3 text-sm text-teal-800 dark:text-teal-200">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Architecture Visual + Status Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
          <img
            src={PRIVACY_IMAGE}
            alt="Isometric diagram of edge privacy filtering turning anonymous silhouettes into scalar metrics"
            referrerPolicy="no-referrer"
            className="h-56 w-full object-cover"
          />
          <div className="p-5 flex flex-wrap items-center justify-between gap-4 border-t border-neutral-200 dark:border-neutral-800">
            <div>
              <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                Zero-Media Persistence Guarantee
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Incoming API payloads pass through <span className="font-mono">FORBIDDEN_MEDIA_KEYS</span> stripping before storage.
              </p>
            </div>
            <span className="font-mono text-sm font-semibold tabular-nums text-teal-700 dark:text-teal-400">
              {status?.rawMediaStoredBytes ?? 0} bytes stored
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4">
          <h3 className="font-display text-base font-semibold text-neutral-900 dark:text-neutral-50">
            Local Privacy Policies
          </h3>

          {status && (
            <div className="space-y-4 text-sm">
              <label className="flex items-center justify-between gap-2">
                <span className="text-neutral-700 dark:text-neutral-300">Edge-only processing</span>
                <input
                  type="checkbox"
                  checked={status.settings.edgeOnlyProcessing}
                  onChange={(e) => handleSavePolicy({ edgeOnlyProcessing: e.target.checked })}
                  className="h-4 w-4 accent-teal-700"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-xs text-neutral-600 dark:text-neutral-400">
                  <span>k-Anonymity min group</span>
                  <span className="font-mono tabular-nums">{status.settings.kAnonymityMinGroup}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={status.settings.kAnonymityMinGroup}
                  onChange={(e) => handleSavePolicy({ kAnonymityMinGroup: Number(e.target.value) })}
                  className="mt-1.5 w-full accent-teal-700"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-xs text-neutral-600 dark:text-neutral-400">
                  <span>Retention window (days)</span>
                  <span className="font-mono tabular-nums">{status.settings.retentionDays}d</span>
                </div>
                <input
                  type="range"
                  min={7}
                  max={90}
                  step={1}
                  value={status.settings.retentionDays}
                  onChange={(e) => handleSavePolicy({ retentionDays: Number(e.target.value) })}
                  className="mt-1.5 w-full accent-teal-700"
                />
              </label>

              <div className="border-t border-neutral-200 dark:border-neutral-800 pt-3 flex items-center justify-between">
                <span className="text-xs font-mono text-neutral-500">
                  Salt: {status.tokenSaltPreview}
                </span>
                <button
                  type="button"
                  onClick={handlePurge}
                  className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 dark:border-neutral-700 px-3 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Purge Expired
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Audit Log & Course Management */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
          <div className="border-b border-neutral-200 dark:border-neutral-800 px-5 py-4">
            <h3 className="font-display text-base font-semibold text-neutral-900 dark:text-neutral-50">
              Immutable Privacy Audit Log
            </h3>
          </div>
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-neutral-500">
                <tr>
                  <th className="px-5 py-2.5">Timestamp</th>
                  <th className="px-5 py-2.5">Event</th>
                  <th className="px-5 py-2.5">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {auditLog.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-5 py-2.5 font-mono tabular-nums text-neutral-500 whitespace-nowrap">
                      {new Date(entry.timestamp).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-5 py-2.5 font-mono font-medium text-neutral-800 dark:text-neutral-200 whitespace-nowrap">
                      {entry.eventType}
                    </td>
                    <td className="px-5 py-2.5 text-neutral-600 dark:text-neutral-400">
                      {entry.detail}
                      {entry.strippedKeys.length > 0 && (
                        <span className="ml-1.5 font-mono text-amber-700 dark:text-amber-400">
                          [{entry.strippedKeys.join(', ')}]
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5">
          <h3 className="font-display text-base font-semibold text-neutral-900 dark:text-neutral-50">
            Course Catalog ({courses.length})
          </h3>
          <form onSubmit={handleAddCourse} className="mt-4 space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                placeholder="CS 301"
                className="col-span-1 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-1.5 text-sm text-neutral-900 dark:text-neutral-100"
              />
              <input
                type="text"
                required
                value={courseTitle}
                onChange={(e) => setCourseTitle(e.target.value)}
                placeholder="Course title"
                className="col-span-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-1.5 text-sm text-neutral-900 dark:text-neutral-100"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={courseInstructor}
                onChange={(e) => setCourseInstructor(e.target.value)}
                placeholder="Instructor"
                className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-1.5 text-sm text-neutral-900 dark:text-neutral-100"
              />
              <input
                type="number"
                min={50}
                max={98}
                value={courseTarget}
                onChange={(e) => setCourseTarget(Number(e.target.value))}
                placeholder="Target %"
                className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-1.5 text-sm font-mono tabular-nums text-neutral-900 dark:text-neutral-100"
              />
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-xs font-medium text-white hover:bg-teal-600 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Course
            </button>
          </form>

          <ul className="mt-4 divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
            {courses.map((c) => (
              <li key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
                    {c.code} · {c.title}
                  </p>
                  <p className="text-neutral-500">{c.instructor}</p>
                </div>
                <span className="font-mono tabular-nums text-neutral-600 dark:text-neutral-400 shrink-0">
                  Target {c.targetEngagement}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
