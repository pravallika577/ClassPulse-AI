import { Check, Copy, Cpu, Database, Lock, Mic, Monitor, ShieldCheck } from 'lucide-react';
import { useState } from 'react';

const EDGE_NODE_IMAGE_URL = '/src/assets/images/architecture_edge_node_1798014773357.jpg';

const PYTHON_OPENCV_SNIPPET = `import cv2
import sqlite3
from datetime import date

def record_local_attendance(student_id: str, confidence: float):
    """Writes verified attendance strictly to local SQLite—zero frames stored."""
    conn = sqlite3.connect("data/classpulse.sqlite")
    cur = conn.cursor()

    # Enforce biometric consent check before accepting recognition output
    cur.execute("SELECT biometric_consent FROM students WHERE id = ?", (student_id,))
    row = cur.fetchone()
    if not row or row[0] != 1:
        conn.close()
        return {"status": "skipped", "reason": "no_biometric_consent"}

    cur.execute("""
        INSERT INTO attendance (date, student_id, status, method, confidence, updated_by, updated_at)
        VALUES (?, ?, 'present', 'simulated-recognition', ?, 'Python OpenCV Edge', datetime('now'))
        ON CONFLICT(date, student_id) DO UPDATE SET
            status = 'present',
            confidence = excluded.confidence,
            updated_at = excluded.updated_at
    """, (date.today().isoformat(), student_id, round(confidence, 1)))
    conn.commit()
    conn.close()
    return {"status": "recorded", "media_stored_bytes": 0}`;

const PYTHON_AUDIO_SNIPPET = `import numpy as np
import librosa

def extract_privacy_safe_audio_metrics(pcm_samples: np.ndarray, sr: int = 16000):
    """Extracts aggregate classroom energy & turn estimates; discards raw audio."""
    rms = librosa.feature.rms(y=pcm_samples)[0]
    avg_energy = float(np.clip(np.mean(rms) * 400, 0, 100))
    peak_level = float(np.clip(np.max(rms) * 400, 0, 100))

    # Threshold activity ratio (never stores spoken words or transcripts)
    active_frames = rms > (np.mean(rms) * 0.65)
    speech_pct = round(float(np.mean(active_frames)) * 100, 1)
    silence_pct = round(100.0 - speech_pct, 1)

    return {
        "avg_energy": round(avg_energy),
        "peak_level": round(peak_level),
        "speech_activity_percent": speech_pct,
        "silence_percent": silence_pct,
        "raw_audio_retained": False,
    }`;

export function ArchitectureView({ dbPath, geminiConfigured }: { dbPath: string; geminiConfigured: boolean }) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleCopy = (id: string, code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6 animate-view-in">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-xs font-medium text-[#6D5BD0] mb-1">
          Offline-First Technical Blueprint · Presentation Reference
        </p>
        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1B33]">
          System Architecture &amp; Stack
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          How ClassPulse AI connects local computer vision, audio signal processing, SQLite persistence, and privacy-sanitized AI reasoning.
        </p>
      </div>

      {/* Hero Split: Edge Diagram + Active Runtime Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
          {!imgFailed ? (
            <img
              src={EDGE_NODE_IMAGE_URL}
              alt="Isometric diagram of local classroom privacy-first edge device"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover min-h-[260px]"
            />
          ) : (
            <div className="h-full min-h-[260px] bg-gradient-to-br from-[#F5F3FE] to-[#E9EEF9] flex items-center justify-center p-8 text-center">
              <div className="space-y-2">
                <Cpu className="h-10 w-10 mx-auto text-[#6D5BD0]" />
                <p className="font-display font-semibold text-[#0F1B33]">Local Edge Processing Node</p>
                <p className="text-xs text-slate-600">Optical + Acoustic DSP + Encrypted Local SQLite</p>
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-5">
          <div>
            <h3 className="font-display text-base font-semibold text-[#0F1B33]">
              Active Prototype vs. Edge Reference
            </h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              This live web prototype runs a real local SQLite database and real authentication/AI endpoints, while clearly flagging simulated computer-vision recognition and demonstration engagement curves.
            </p>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between border-t border-slate-100 pt-3">
              <span className="inline-flex items-center gap-2 font-medium text-[#0F1B33]">
                <Database className="h-4 w-4 text-[#2563EB]" /> Local SQLite Database
              </span>
              <span className="font-mono text-emerald-700 font-semibold">Live · {dbPath}</span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 pt-3">
              <span className="inline-flex items-center gap-2 font-medium text-[#0F1B33]">
                <Lock className="h-4 w-4 text-[#6D5BD0]" /> Teacher / Admin Auth
              </span>
              <span className="font-mono text-emerald-700 font-semibold">Live · scrypt + Bearer</span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 pt-3">
              <span className="inline-flex items-center gap-2 font-medium text-[#0F1B33]">
                <Mic className="h-4 w-4 text-[#2563EB]" /> Audio Waveform DSP
              </span>
              <span className="font-mono text-emerald-700 font-semibold">Live · Web Audio API</span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 pt-3">
              <span className="inline-flex items-center gap-2 font-medium text-[#0F1B33]">
                <ShieldCheck className="h-4 w-4 text-[#6D5BD0]" /> AI Analytical Reasoning
              </span>
              <span className="font-mono text-[#5B48C4] font-semibold">
                {geminiConfigured ? 'Live Gemini + Local Rules' : 'Local Rules Active'}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 pt-3">
              <span className="inline-flex items-center gap-2 font-medium text-[#0F1B33]">
                <Monitor className="h-4 w-4 text-amber-700" /> OpenCV Face Matching
              </span>
              <span className="font-mono text-amber-700 font-semibold">Simulated · Consent-Gated</span>
            </div>
          </div>
        </section>
      </div>

      {/* Simulated vs. Actual Transparency Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="font-display text-base font-semibold text-[#0F1B33]">
            Measurement Transparency Matrix
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Explicit separation between actual measured records and simulated demonstration outputs
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-6 text-left">Module</th>
                <th className="py-3 px-4 text-left">Data Source</th>
                <th className="py-3 px-4 text-left">Classification</th>
                <th className="py-3 px-6 text-left">Privacy Guarantee</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              <tr>
                <td className="py-3.5 px-6 font-medium text-[#0F1B33]">Students &amp; Biometric Consent</td>
                <td className="py-3.5 px-4 text-slate-600">SQLite `students` table</td>
                <td className="py-3.5 px-4 font-semibold text-emerald-700">Actual Persistent Record</td>
                <td className="py-3.5 px-6 text-slate-600">Minimal fields only; no photos stored</td>
              </tr>
              <tr>
                <td className="py-3.5 px-6 font-medium text-[#0F1B33]">Manual Attendance &amp; Corrections</td>
                <td className="py-3.5 px-4 text-slate-600">SQLite `attendance` table</td>
                <td className="py-3.5 px-4 font-semibold text-emerald-700">Actual Persistent Record</td>
                <td className="py-3.5 px-6 text-slate-600">Teacher/Admin attribution in audit log</td>
              </tr>
              <tr>
                <td className="py-3.5 px-6 font-medium text-[#0F1B33]">Automated Face Recognition Scan</td>
                <td className="py-3.5 px-4 text-slate-600">Consent-gated recognition demo</td>
                <td className="py-3.5 px-4 font-semibold text-amber-700">Simulated Demonstration</td>
                <td className="py-3.5 px-6 text-slate-600">Skips non-consented students; 0 frames saved</td>
              </tr>
              <tr>
                <td className="py-3.5 px-6 font-medium text-[#0F1B33]">Classroom Engagement Timelines</td>
                <td className="py-3.5 px-4 text-slate-600">SQLite `sessions` demo records</td>
                <td className="py-3.5 px-4 font-semibold text-amber-700">Simulated Demonstration</td>
                <td className="py-3.5 px-6 text-slate-600">Aggregate only; no facial emotion inference</td>
              </tr>
              <tr>
                <td className="py-3.5 px-6 font-medium text-[#0F1B33]">Live Microphone Amplitude Capture</td>
                <td className="py-3.5 px-4 text-slate-600">Browser Web Audio API</td>
                <td className="py-3.5 px-4 font-semibold text-[#2563EB]">Actual Amplitude + Sim Rating</td>
                <td className="py-3.5 px-6 text-slate-600">Raw audio discarded immediately on stop</td>
              </tr>
              <tr>
                <td className="py-3.5 px-6 font-medium text-[#0F1B33]">AI Teaching Insights</td>
                <td className="py-3.5 px-4 text-slate-600">Gemini API + Local Rule Engine</td>
                <td className="py-3.5 px-4 font-semibold text-[#5B48C4]">Real AI / Rule-Based</td>
                <td className="py-3.5 px-6 text-slate-600">Anonymized aggregate stats only (no PII)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Python / OpenCV / Librosa Reference Code */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#0F1B33]">
                Python + OpenCV → SQLite Adapter
              </h3>
              <p className="text-xs text-slate-500">Drop-in edge worker schema integration</p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('cv', PYTHON_OPENCV_SNIPPET)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-[#0F1B33] hover:bg-slate-50 cursor-pointer"
            >
              {copiedId === 'cv' ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedId === 'cv' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="bg-[#0F1B33] text-slate-100 p-4 text-[11px] leading-relaxed overflow-x-auto font-mono">
            <code>{PYTHON_OPENCV_SNIPPET}</code>
          </pre>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#0F1B33]">
                Python + Librosa Audio DSP Pipeline
              </h3>
              <p className="text-xs text-slate-500">Amplitude-only feature extraction</p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('audio', PYTHON_AUDIO_SNIPPET)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-[#0F1B33] hover:bg-slate-50 cursor-pointer"
            >
              {copiedId === 'audio' ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedId === 'audio' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="bg-[#0F1B33] text-slate-100 p-4 text-[11px] leading-relaxed overflow-x-auto font-mono">
            <code>{PYTHON_AUDIO_SNIPPET}</code>
          </pre>
        </section>
      </div>
    </div>
  );
}
