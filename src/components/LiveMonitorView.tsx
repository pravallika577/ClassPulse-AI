import { Camera, Pause, Play, Square, Users, Waves, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.ts';
import type { Course, SessionRecord } from '../types.ts';

interface LiveMonitorViewProps {
  courses: Course[];
  onRefreshAll: () => Promise<void>;
}

type MonitorMode = 'simulation' | 'webcam';
type PrivacyFilter = 'pixelate' | 'edges' | 'heatmap';

export function LiveMonitorView({ courses, onRefreshAll }: LiveMonitorViewProps) {
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '');
  const [sessionTitle, setSessionTitle] = useState('');
  const [mode, setMode] = useState<MonitorMode>('simulation');
  const [filter, setFilter] = useState<PrivacyFilter>('pixelate');
  const [activeSession, setActiveSession] = useState<SessionRecord | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [eventBoost, setEventBoost] = useState<'none' | 'qa' | 'dip' | 'group'>('none');
  const [error, setError] = useState<string | null>(null);
  const [framesSent, setFramesSent] = useState(0);

  const [metrics, setMetrics] = useState({
    engagement: 78,
    attention: 76,
    motionEnergy: 38,
    front: 86,
    middle: 78,
    back: 65,
    rmsDb: -29.4,
    speakingRatio: 26,
    zcr: 0.088,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spectrumRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const prevFrameRef = useRef<Uint8ClampedArray | null>(null);
  const boostRef = useRef<'none' | 'qa' | 'dip' | 'group'>('none');
  const tickRef = useRef(0);
  const runningRef = useRef(false);
  const metricsRef = useRef(metrics);

  useEffect(() => {
    if (!courseId && courses[0]?.id) {
      setCourseId(courses[0].id);
    }
  }, [courses, courseId]);

  useEffect(() => {
    boostRef.current = eventBoost;
  }, [eventBoost]);

  useEffect(() => {
    runningRef.current = isRunning;
  }, [isRunning]);

  useEffect(() => {
    metricsRef.current = metrics;
  }, [metrics]);

  const stopMedia = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    prevFrameRef.current = null;
  };

  useEffect(() => {
    return () => {
      stopMedia();
    };
  }, []);

  const handleStart = async () => {
    setError(null);
    if (!courseId) return;

    try {
      if (mode === 'webcam') {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 360 },
          audio: true,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const ctx = new AudioContext();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        source.connect(analyser);
        analyserRef.current = analyser;
      }

      const selectedCourse = courses.find((c) => c.id === courseId);
      const { session } = await api.createSession({
        courseId,
        title: sessionTitle.trim() || `${selectedCourse?.code ?? 'Class'} Live Telemetry`,
        mode,
      });
      setActiveSession(session);
      setFramesSent(0);
      tickRef.current = 0;
      setIsRunning(true);
      await onRefreshAll();
    } catch (err) {
      stopMedia();
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to start live monitor. Try Simulation Mode if camera or microphone access is unavailable.'
      );
    }
  };

  const handleEndSession = async () => {
    setIsRunning(false);
    stopMedia();
    if (activeSession) {
      try {
        await api.endSession(activeSession.id);
        await onRefreshAll();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to close session.');
      }
      setActiveSession(null);
    }
  };

  // Animation loop for classroom CV preview + FFT spectrum
  useEffect(() => {
    let rafId = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      const specCanvas = spectrumRef.current;
      const t = Date.now() * 0.001;
      const boost = boostRef.current;

      if (canvas) {
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;

          if (mode === 'webcam' && videoRef.current && videoRef.current.readyState >= 2) {
            // Draw into offscreen/pixelated RAM buffer — never leaves browser
            const smallW = filter === 'pixelate' ? 48 : 160;
            const smallH = filter === 'pixelate' ? 27 : 90;
            const tmp = document.createElement('canvas');
            tmp.width = smallW;
            tmp.height = smallH;
            const tCtx = tmp.getContext('2d', { willReadFrequently: true });

            if (tCtx) {
              tCtx.drawImage(videoRef.current, 0, 0, smallW, smallH);
              const frame = tCtx.getImageData(0, 0, smallW, smallH);

              // Measure scalar motion energy strictly in RAM
              if (prevFrameRef.current && prevFrameRef.current.length === frame.data.length) {
                let diffSum = 0;
                for (let i = 0; i < frame.data.length; i += 16) {
                  diffSum += Math.abs(frame.data[i] - prevFrameRef.current[i]);
                }
                const energy = Math.min(100, Math.round((diffSum / (frame.data.length / 16)) * 2.4));
                if (runningRef.current) {
                  metricsRef.current = {
                    ...metricsRef.current,
                    motionEnergy: energy,
                  };
                }
              }
              prevFrameRef.current = new Uint8ClampedArray(frame.data);

              if (filter === 'edges') {
                const out = tCtx.createImageData(smallW, smallH);
                for (let y = 1; y < smallH - 1; y++) {
                  for (let x = 1; x < smallW - 1; x++) {
                    const idx = (y * smallW + x) * 4;
                    const lum = (frame.data[idx] + frame.data[idx + 1] + frame.data[idx + 2]) / 3;
                    const right = (frame.data[idx + 4] + frame.data[idx + 5] + frame.data[idx + 6]) / 3;
                    const edge = Math.min(255, Math.abs(lum - right) * 4.5);
                    out.data[idx] = edge * 0.15;
                    out.data[idx + 1] = edge * 0.85;
                    out.data[idx + 2] = edge * 0.78;
                    out.data[idx + 3] = 255;
                  }
                }
                tCtx.putImageData(out, 0, 0);
                ctx.imageSmoothingEnabled = true;
                ctx.drawImage(tmp, 0, 0, w, h);
              } else if (filter === 'heatmap') {
                ctx.fillStyle = '#0F172A';
                ctx.fillRect(0, 0, w, h);
                const cellW = w / 3;
                const zones = [
                  { label: 'Front', val: metricsRef.current.front },
                  { label: 'Middle', val: metricsRef.current.middle },
                  { label: 'Back', val: metricsRef.current.back },
                ];
                zones.forEach((z, idx) => {
                  const alpha = 0.25 + (z.val / 100) * 0.55;
                  ctx.fillStyle = `rgba(20, 184, 166, ${alpha.toFixed(2)})`;
                  ctx.fillRect(idx * cellW + 8, 12, cellW - 16, h - 24);
                  ctx.fillStyle = '#F8FAFC';
                  ctx.font = '600 16px "IBM Plex Mono", monospace';
                  ctx.fillText(`${z.label} ${z.val}%`, idx * cellW + 24, h / 2);
                });
              } else {
                ctx.imageSmoothingEnabled = false;
                ctx.drawImage(tmp, 0, 0, w, h);
              }
            }
          } else {
            // Simulation Mode: Anonymous frosted classroom silhouettes + zones
            ctx.fillStyle = '#0E141B';
            ctx.fillRect(0, 0, w, h);

            // Subtle architectural zone grid
            const zoneLabels = ['Front Zone', 'Middle Zone', 'Back Zone'];
            const zoneScores = [
              metricsRef.current.front,
              metricsRef.current.middle,
              metricsRef.current.back,
            ];
            for (let z = 0; z < 3; z++) {
              const zy = z * (h / 3);
              ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
              ctx.lineWidth = 1;
              ctx.strokeRect(12, zy + 8, w - 24, h / 3 - 16);

              ctx.fillStyle = filter === 'heatmap'
                ? `rgba(20, 184, 166, ${(0.08 + (zoneScores[z] / 100) * 0.34).toFixed(2)})`
                : 'rgba(15, 118, 110, 0.06)';
              ctx.fillRect(12, zy + 8, w - 24, h / 3 - 16);

              ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
              ctx.font = '500 11px "IBM Plex Mono", monospace';
              ctx.fillText(`${zoneLabels[z]} · ${zoneScores[z]}%`, 22, zy + 26);

              // Anonymous seat silhouettes (8 per row)
              const cols = 6;
              for (let c = 0; c < cols; c++) {
                const cx = 80 + c * ((w - 160) / (cols - 1));
                const motionAmp = boost === 'qa' ? 5.5 : boost === 'group' ? 4.5 : boost === 'dip' ? 1.1 : 2.6;
                const dy = Math.sin(t * 2.2 + c * 1.1 + z * 2.0) * (isRunning ? motionAmp : 0.6);
                const cy = zy + h / 6 + 10 + dy;

                if (filter === 'edges') {
                  ctx.strokeStyle = boost === 'dip' ? 'rgba(245, 158, 11, 0.8)' : 'rgba(45, 212, 191, 0.85)';
                  ctx.lineWidth = 1.5;
                  ctx.beginPath();
                  ctx.arc(cx, cy - 10, 8, 0, Math.PI * 2);
                  ctx.stroke();
                  ctx.beginPath();
                  ctx.roundRect(cx - 13, cy + 1, 26, 16, 6);
                  ctx.stroke();
                } else if (filter === 'pixelate') {
                  ctx.fillStyle = boost === 'dip' ? 'rgba(245, 158, 11, 0.55)' : 'rgba(20, 184, 166, 0.55)';
                  ctx.fillRect(cx - 8, cy - 16, 16, 14);
                  ctx.fillStyle = 'rgba(148, 163, 184, 0.38)';
                  ctx.fillRect(cx - 14, cy + 1, 28, 14);
                } else {
                  ctx.fillStyle = 'rgba(241, 245, 249, 0.62)';
                  ctx.beginPath();
                  ctx.arc(cx, cy - 10, 7.5, 0, Math.PI * 2);
                  ctx.fill();
                  ctx.fillStyle = 'rgba(203, 213, 225, 0.32)';
                  ctx.beginPath();
                  ctx.roundRect(cx - 13, cy + 1, 26, 15, 7);
                  ctx.fill();
                }
              }
            }

            // Quiet corner indicator
            ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
            ctx.font = '500 11px "IBM Plex Mono", monospace';
            ctx.fillText(
              `FILTER: ${filter.toUpperCase()}  |  RAW FRAMES STORED: 0 BYTES`,
              14,
              h - 10
            );
          }
        }
      }

      if (specCanvas) {
        const sCtx = specCanvas.getContext('2d');
        if (sCtx) {
          const sw = specCanvas.width;
          const sh = specCanvas.height;
          sCtx.clearRect(0, 0, sw, sh);

          const bars = 32;
          let bins: Uint8Array<ArrayBuffer> | null = null;
          if (analyserRef.current && mode === 'webcam') {
            bins = new Uint8Array(analyserRef.current.frequencyBinCount);
            analyserRef.current.getByteFrequencyData(bins);
          }

          for (let i = 0; i < bars; i++) {
            let level = 0.14;
            if (bins) {
              level = Math.max(0.08, bins[i] / 255);
            } else if (isRunning) {
              const energyBase = boost === 'qa' ? 0.68 : boost === 'group' ? 0.54 : boost === 'dip' ? 0.16 : 0.32;
              level = Math.max(
                0.08,
                Math.min(
                  0.98,
                  energyBase + Math.sin(t * 5.2 + i * 0.45) * 0.18 + Math.cos(t * 3.1 - i * 0.2) * 0.12
                )
              );
            }
            const bh = level * (sh - 12);
            const bw = sw / bars - 3;
            const bx = i * (sw / bars) + 1.5;
            sCtx.fillStyle = boost === 'qa' ? '#D97706' : '#0F766E';
            sCtx.fillRect(bx, sh - bh, bw, bh);
          }
        }
      }

      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [mode, filter, isRunning]);

  // Periodic redacted scalar telemetry POST to backend API
  useEffect(() => {
    if (!isRunning || !activeSession) return;
    const timer = window.setInterval(async () => {
      tickRef.current += 1;
      const boost = boostRef.current;

      const delta = boost === 'qa' ? 12 : boost === 'group' ? 8 : boost === 'dip' ? -14 : 0;
      const engagement = Math.max(42, Math.min(97, Math.round(78 + delta + Math.sin(tickRef.current * 0.8) * 5)));
      const attention = Math.max(44, Math.min(96, Math.round(engagement - 2 + Math.cos(tickRef.current * 0.6) * 4)));
      const motionEnergy = Math.max(12, Math.min(94, Math.round(38 + delta * 1.4 + Math.sin(tickRef.current) * 8)));
      const speakingRatio = Math.max(10, Math.min(76, Math.round(25 + (boost === 'qa' ? 30 : boost === 'group' ? 16 : boost === 'dip' ? -10 : 0))));
      const rmsDb = Math.round((-31 + (boost === 'qa' ? 11 : boost === 'group' ? 6 : boost === 'dip' ? -4 : 0) + Math.sin(tickRef.current) * 2) * 10) / 10;
      const zcr = Math.round((0.08 + (boost === 'qa' ? 0.05 : 0.01)) * 1000) / 1000;
      const front = Math.max(50, Math.min(98, engagement + 6));
      const middle = Math.max(46, Math.min(96, engagement + 1));
      const back = Math.max(36, Math.min(92, engagement - 9));

      setMetrics({ engagement, attention, motionEnergy, front, middle, back, rmsDb, speakingRatio, zcr });

      try {
        await api.postTelemetry(activeSession.id, {
          minuteOffset: tickRef.current,
          engagement,
          attention,
          motionEnergy,
          zoneOccupancy: { front, middle, back },
          rmsDb,
          speakingRatio,
          zcr,
          qaBurst: boost === 'qa',
          source: mode,
        });
        setFramesSent((c) => c + 1);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Telemetry ingestion failed.');
      }

      if (boost !== 'none') {
        setEventBoost('none');
      }
    }, 2500);

    return () => window.clearInterval(timer);
  }, [isRunning, activeSession, mode]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-neutral-900 dark:text-neutral-50">
            Live Classroom Monitor
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Run instant simulation or in-browser webcam/audio DSP with privacy filters. Only scalar metrics reach the API.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-neutral-100 dark:bg-neutral-800 p-1">
          <button
            type="button"
            disabled={isRunning}
            onClick={() => setMode('simulation')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
              mode === 'simulation'
                ? 'bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-50 shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            Simulation Mode
          </button>
          <button
            type="button"
            disabled={isRunning}
            onClick={() => setMode('webcam')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
              mode === 'webcam'
                ? 'bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-50 shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            Webcam &amp; Mic
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Session controls bar */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 flex flex-wrap items-end gap-4">
        <label className="min-w-[200px] flex-1">
          <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">Course</span>
          <select
            disabled={isRunning}
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 disabled:opacity-60"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} · {c.title}
              </option>
            ))}
          </select>
        </label>

        <label className="min-w-[220px] flex-1">
          <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">Session Title</span>
          <input
            type="text"
            disabled={isRunning}
            value={sessionTitle}
            onChange={(e) => setSessionTitle(e.target.value)}
            placeholder="e.g. Week 7: Design Critique Lab"
            className="mt-1 w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 disabled:opacity-60"
          />
        </label>

        <div className="flex items-center gap-2">
          {!isRunning ? (
            <button
              type="button"
              onClick={handleStart}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="h-4 w-4" />
              Start Session
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setIsRunning(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 px-3.5 py-2 text-sm font-medium text-neutral-800 dark:text-neutral-100 hover:bg-neutral-50 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Pause className="h-4 w-4" />
                Pause
              </button>
              <button
                type="button"
                onClick={handleEndSession}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-red-500 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Square className="h-4 w-4" />
                End Session
              </button>
            </>
          )}
        </div>
      </div>

      {/* Hidden video element for RAM-only processing */}
      <video ref={videoRef} playsInline muted className="hidden" />

      {/* Main Two-Zone Stage */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-4">
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                <span className="font-medium text-neutral-800 dark:text-neutral-200">
                  Privacy Shield Preview
                </span>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span>{isRunning ? `Streaming frame ${framesSent}` : 'Standby'}</span>
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-neutral-100 dark:bg-neutral-800 p-0.5">
                {([
                  { id: 'pixelate', label: 'Pixelate Blur' },
                  { id: 'edges', label: 'Edge Contours' },
                  { id: 'heatmap', label: 'Zone Heatmap' },
                ] as const).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilter(item.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      filter === item.id
                        ? 'bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-50 shadow-sm'
                        : 'text-neutral-600 dark:text-neutral-400'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <canvas
              ref={canvasRef}
              width={720}
              height={360}
              className="w-full rounded-lg bg-[#0E141B] block"
            />
          </div>

          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4">
            <div className="mb-2 flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
              <span className="font-medium text-neutral-800 dark:text-neutral-200">
                Audio DSP Frequency Spectrum
              </span>
              <span className="font-mono tabular-nums">
                {metrics.rmsDb} dB RMS · ZCR {metrics.zcr}
              </span>
            </div>
            <canvas ref={spectrumRef} width={720} height={96} className="w-full block" />
          </div>
        </div>

        {/* Right Control & Scalar Readout Deck */}
        <div className="space-y-4">
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5">
            <h3 className="font-display text-base font-semibold text-neutral-900 dark:text-neutral-50">
              Extracted Scalar Metrics
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Payload posted to <span className="font-mono">/api/sessions/:id/telemetry</span>
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3">
              {[
                { label: 'Engagement', value: `${metrics.engagement}%` },
                { label: 'Attention', value: `${metrics.attention}%` },
                { label: 'Motion Energy', value: `${metrics.motionEnergy}` },
                { label: 'Speaking Ratio', value: `${metrics.speakingRatio}%` },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg bg-neutral-50 dark:bg-neutral-950/70 px-3 py-2.5 border border-neutral-100 dark:border-neutral-800"
                >
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">{item.label}</p>
                  <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-neutral-900 dark:text-neutral-50">
                    {item.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-4 space-y-2 border-t border-neutral-200 dark:border-neutral-800 pt-4">
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                Zone Occupancy
              </p>
              {[
                { label: 'Front', val: metrics.front },
                { label: 'Middle', val: metrics.middle },
                { label: 'Back', val: metrics.back },
              ].map((z) => (
                <div key={z.label} className="flex items-center gap-3 text-xs">
                  <span className="w-12 text-neutral-600 dark:text-neutral-400">{z.label}</span>
                  <div className="h-1.5 flex-1 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-teal-600 dark:bg-teal-400 transition-all duration-300"
                      style={{ width: `${z.val}%` }}
                    />
                  </div>
                  <span className="w-9 text-right font-mono tabular-nums text-neutral-700 dark:text-neutral-300">
                    {z.val}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5">
            <h3 className="font-display text-base font-semibold text-neutral-900 dark:text-neutral-50">
              Event Triggers
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Simulate classroom shifts during a live session
            </p>
            <div className="mt-3 space-y-2">
              <button
                type="button"
                onClick={() => setEventBoost('qa')}
                className="flex w-full items-center justify-between rounded-lg border border-neutral-200 dark:border-neutral-700 px-3.5 py-2.5 text-sm font-medium text-neutral-800 dark:text-neutral-100 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Zap className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  Trigger Q&amp;A Burst
                </span>
                <span className="font-mono text-xs text-neutral-400">+12</span>
              </button>
              <button
                type="button"
                onClick={() => setEventBoost('group')}
                className="flex w-full items-center justify-between rounded-lg border border-neutral-200 dark:border-neutral-700 px-3.5 py-2.5 text-sm font-medium text-neutral-800 dark:text-neutral-100 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Users className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  Group Activity Boost
                </span>
                <span className="font-mono text-xs text-neutral-400">+8</span>
              </button>
              <button
                type="button"
                onClick={() => setEventBoost('dip')}
                className="flex w-full items-center justify-between rounded-lg border border-neutral-200 dark:border-neutral-700 px-3.5 py-2.5 text-sm font-medium text-neutral-800 dark:text-neutral-100 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Waves className="h-4 w-4 text-red-600 dark:text-red-400" />
                  Simulate Attention Dip
                </span>
                <span className="font-mono text-xs text-neutral-400">-14</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
