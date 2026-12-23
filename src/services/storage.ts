import { createSeedState } from '../data/seedData.ts';
import type { ClassPulseState } from '../types/classpulse.ts';

const STORAGE_KEY = 'classpulse_ai_offline_state_v1';

export function loadLocalState(): ClassPulseState {
  if (typeof window === 'undefined') return createSeedState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedState();
      saveLocalState(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<ClassPulseState>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.students)) {
      const seed = createSeedState();
      saveLocalState(seed);
      return seed;
    }
    const fallback = createSeedState();
    return {
      version: 2,
      students: parsed.students.map((s) => ({
        ...s,
        biometricConsent: Boolean((s as { biometricConsent?: boolean }).biometricConsent),
      })),
      attendance: parsed.attendance ?? {},
      attendanceMeta: parsed.attendanceMeta ?? {},
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : fallback.sessions,
      audioAnalyses: Array.isArray(parsed.audioAnalyses) ? parsed.audioAnalyses : [],
      aiInsights: Array.isArray(parsed.aiInsights) ? parsed.aiInsights : [],
      dismissedInsightIds: Array.isArray(parsed.dismissedInsightIds) ? parsed.dismissedInsightIds : [],
      acknowledgedInsightIds: Array.isArray(parsed.acknowledgedInsightIds) ? parsed.acknowledgedInsightIds : [],
      role: parsed.role === 'admin' ? 'admin' : 'teacher',
      privacy: {
        ...fallback.privacy,
        ...(parsed.privacy ?? {}),
      },
      lastUpdated: parsed.lastUpdated ?? new Date().toISOString(),
    };
  } catch {
    return createSeedState();
  }
}

export function saveLocalState(state: ClassPulseState): void {
  if (typeof window === 'undefined') return;
  try {
    const next: ClassPulseState = {
      ...state,
      lastUpdated: new Date().toISOString(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Gracefully handle quota errors without crashing the UI
  }
}

export function clearAllLocalData(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // noop
  }
}

export function getStorageUsageBytes(): { usedBytes: number; keyName: string } {
  if (typeof window === 'undefined') return { usedBytes: 0, keyName: STORAGE_KEY };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) ?? '';
    const bytes = new Blob([raw]).size;
    return { usedBytes: bytes, keyName: STORAGE_KEY };
  } catch {
    return { usedBytes: 0, keyName: STORAGE_KEY };
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function downloadCSV(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const escapeCell = (val: string | number): string => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csvContent = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadJSONBackup(state: ClassPulseState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `classpulse-local-backup-${new Date().toISOString().slice(0, 10)}.json`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
