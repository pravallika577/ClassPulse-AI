import {
  AudioLines,
  Mic,
  MicOff,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  analyzeLocalAudioFile,
  buildSimulatedAnalysisRecord,
  buildSimulatedWaveform,
  formatDuration,
} from '../services/audioProcessor.ts';
import type { AudioAnalysisRecord } from '../types/classpulse.ts';

interface AudioAnalysisViewProps {
  audioAnalyses: AudioAnalysisRecord[];
  allowLocalMicrophone: boolean;
  onAddAnalysis: (record: AudioAnalysisRecord) => void;
  onDeleteAnalysis: (id: string) => void;
  onMicrophoneActiveChange: (active: boolean) => void;
}

export function AudioAnalysisView({
  audioAnalyses,
  allowLocalMicrophone,
  onAddAnalysis,
  onDeleteAnalysis,
  onMicrophoneActiveChange,
}: AudioAnalysisViewProps) {
  const [selectedId, setSelectedId] = useState<string>(audioAnalyses[0]?.id ?? '');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingMode, setRecordingMode] = useState<'live-mic' | 'simulated' | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [liveBars, setLiveBars] = useState<number[]>(() => buildSimulatedWaveform(0.8, 48));
  const [statusError, setStatusError] = useState<string | null>(null);
  const [isDecodingFile, setIsDecodingFile] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const collectedBarsRef = useRef<number[]>([]);

  const selectedRecord =
    audioAnalyses.find((a) => a.id === selectedId) ?? audioAnalyses[0] ?? null;

  const cleanupRecording = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    onMicrophoneActiveChange(false);
  };

  useEffect(() => {
    return () => {
      cleanupRecording();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startLiveRecording = async () => {
    setStatusError(null);
    if (!allowLocalMicrophone) {
      setStatusError(
        'Microphone access is disabled in Privacy Settings. Enable it there or use Simulated Capture.'
      );
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatusError('Local microphone access is unavailable in this browser. Try Simulated Capture instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);

      streamRef.current = stream;
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      collectedBarsRef.current = [];
      setElapsedSeconds(0);
      setRecordingMode('live-mic');
      setIsRecording(true);
      onMicrophoneActiveChange(true);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      let frameCount = 0;

      const tick = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        const bars = Array.from({ length: 48 }, (_, i) => {
          const val = dataArray[i % dataArray.length] ?? 0;
          return Math.max(8, Math.min(100, Math.round((val / 255) * 100)));
        });
        setLiveBars(bars);

        frameCount += 1;
        if (frameCount % 6 === 0) {
          const avg = Math.round(bars.reduce((a, b) => a + b, 0) / bars.length);
          collectedBarsRef.current.push(avg);
        }
        rafRef.current = window.requestAnimationFrame(tick);
      };
      rafRef.current = window.requestAnimationFrame(tick);

      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setStatusError('Microphone permission was denied. You can still run Simulated Capture or upload a local audio file.');
      cleanupRecording();
    }
  };

  const startSimulatedRecording = () => {
    setStatusError(null);
    collectedBarsRef.current = [];
    setElapsedSeconds(0);
    setRecordingMode('simulated');
    setIsRecording(true);

    let tick = 0;
    timerRef.current = window.setInterval(() => {
      tick += 1;
      setElapsedSeconds(tick);
      const nextBars = buildSimulatedWaveform(tick * 0.65, 48);
      setLiveBars(nextBars);
      const energy = Math.round(nextBars.reduce((a, b) => a + b, 0) / nextBars.length);
      collectedBarsRef.current.push(energy);
    }, 1000);
  };

  const stopRecording = () => {
    const duration = Math.max(2, elapsedSeconds);
    const mode = recordingMode ?? 'simulated';
    cleanupRecording();
    setIsRecording(false);
    setRecordingMode(null);

    const sourceSamples =
      collectedBarsRef.current.length >= 6
        ? collectedBarsRef.current.slice(-48)
        : liveBars;
    const peak = Math.max(...sourceSamples, 24);
    const avg = Math.round(
      sourceSamples.reduce((a, b) => a + b, 0) / Math.max(1, sourceSamples.length)
    );

    const normalizedBars = Array.from({ length: 48 }, (_, i) => {
      const idx = Math.floor((i / 48) * sourceSamples.length);
      return Math.max(8, Math.min(100, sourceSamples[idx] ?? 20));
    });

    const record = buildSimulatedAnalysisRecord({
      title:
        mode === 'live-mic'
          ? `Local Mic Session (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
          : `Simulated Capture (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
      sourceType: mode === 'live-mic' ? 'live-mic' : 'simulated-demo',
      durationSeconds: duration,
      peakLevel: peak,
      avgEnergy: avg,
      waveformBars: normalizedBars,
    });

    onAddAnalysis(record);
    setSelectedId(record.id);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusError(null);
    setIsDecodingFile(true);
    try {
      const record = await analyzeLocalAudioFile(file);
      onAddAnalysis(record);
      setSelectedId(record.id);
    } catch {
      setStatusError('Could not read the selected audio file locally. Please try a WAV, MP3, or OGG file.');
    } finally {
      setIsDecodingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const displayBars = isRecording ? liveBars : selectedRecord?.waveformBars ?? buildSimulatedWaveform(1.2, 48);

  return (
    <div className="space-y-6 animate-view-in">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-[#6D5BD0] mb-1">
            In-Browser Acoustic Processing · Simulated Analysis
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1B33]">
            Audio Analysis
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Capture local microphone activity or analyze an audio file strictly on-device with zero external uploads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={isRecording || isDecodingFile}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-[#0F1B33] hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-4 w-4 text-slate-500" />
            {isDecodingFile ? 'Decoding Locally...' : 'Upload Local Audio'}
          </button>
        </div>
      </div>

      {/* Controls & Visualizer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0F1B33]">
                Audio Activity Visualization
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isRecording
                  ? recordingMode === 'live-mic'
                    ? 'Microphone active locally · Raw audio is never recorded or uploaded'
                    : 'Running simulated audio waveform capture'
                  : selectedRecord
                  ? `${selectedRecord.title} · ${formatDuration(selectedRecord.durationSeconds)}`
                  : 'Ready to record or upload local audio'}
              </p>
            </div>
            <div className="font-mono text-sm font-semibold tabular-nums text-[#0F1B33]">
              {isRecording ? formatDuration(elapsedSeconds) : selectedRecord ? formatDuration(selectedRecord.durationSeconds) : '0:00'}
            </div>
          </div>

          <div className="p-6 space-y-5">
            {/* Waveform Canvas */}
            <div
              className="flex h-44 items-end gap-1 rounded-xl bg-[#0F1B33] p-5"
              role="img"
              aria-label="Audio amplitude activity bars"
            >
              {displayBars.map((val, idx) => (
                <div
                  key={idx}
                  className="flex-1 rounded-t-sm transition-all duration-150"
                  style={{
                    height: `${Math.max(8, val)}%`,
                    backgroundColor:
                      val > 70 ? '#A99CF0' : val > 40 ? '#6D5BD0' : 'rgba(216,209,248,0.45)',
                  }}
                />
              ))}
            </div>

            {statusError && (
              <p className="text-xs font-medium text-red-700" role="alert">
                {statusError}
              </p>
            )}

            {/* Recording Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                {!isRecording ? (
                  <>
                    <button
                      type="button"
                      onClick={startLiveRecording}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#0F1B33] px-4 py-2 text-sm font-medium text-white hover:bg-[#172747] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Mic className="h-4 w-4" />
                      Start Recording
                    </button>
                    <button
                      type="button"
                      onClick={startSimulatedRecording}
                      className="inline-flex items-center gap-2 rounded-lg border border-[#D8D1F8] bg-[#F5F3FE] px-4 py-2 text-sm font-medium text-[#5B48C4] hover:bg-[#ECE8FC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <AudioLines className="h-4 w-4" />
                      Simulate Capture
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="inline-flex items-center gap-2 rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Square className="h-4 w-4 fill-current" />
                    Stop Recording &amp; Summarize
                  </button>
                )}
              </div>

              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                {isRecording && recordingMode === 'live-mic' ? (
                  <Mic className="h-3.5 w-3.5 text-red-700" />
                ) : (
                  <MicOff className="h-3.5 w-3.5 text-slate-400" />
                )}
                {isRecording && recordingMode === 'live-mic'
                  ? 'Live microphone active'
                  : 'Microphone inactive'}
              </span>
            </div>

            {/* Interaction Summary Metrics */}
            {selectedRecord && !isRecording && (
              <div className="border-t border-slate-100 pt-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-display text-sm font-semibold text-[#0F1B33]">
                    Participation &amp; Interaction Summary
                  </h4>
                  <span className="text-xs font-medium text-[#5B48C4]">
                    Simulated analysis output · Ready for local DSP
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <p className="text-xs text-slate-500">Speech Activity</p>
                    <p className="mt-1 font-mono text-xl font-semibold text-[#0F1B33] tabular-nums">
                      {selectedRecord.speechActivityPercent}%
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Pause / Silence</p>
                    <p className="mt-1 font-mono text-xl font-semibold text-[#0F1B33] tabular-nums">
                      {selectedRecord.silencePercent}%
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Est. Turn Shifts</p>
                    <p className="mt-1 font-mono text-xl font-semibold text-[#0F1B33] tabular-nums">
                      {selectedRecord.turnCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Session Profile</p>
                    <p className="mt-1 text-sm font-semibold text-[#6D5BD0]">
                      {selectedRecord.interactionRating}
                    </p>
                  </div>
                </div>

                <p className="rounded-lg bg-[#F5F3FE] p-3.5 text-xs leading-relaxed text-[#2A1F69]">
                  {selectedRecord.summary}
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Saved Analyses List */}
        <section className="lg:col-span-4 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="font-display text-base font-semibold text-[#0F1B33]">
              Local Audio Summaries
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Only amplitude envelopes are saved—never raw audio recordings.
            </p>
          </div>
          <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
            {audioAnalyses.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">
                No audio summaries yet. Record, simulate, or upload a local file to generate a summary.
              </div>
            ) : (
              audioAnalyses.map((item) => {
                const active = selectedRecord?.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`p-4 flex items-start justify-between gap-3 transition-colors ${
                      active ? 'bg-[#F5F3FE]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <p className="text-sm font-semibold text-[#0F1B33] truncate">
                        {item.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {item.sourceType === 'live-mic'
                          ? 'Live Mic'
                          : item.sourceType === 'file-upload'
                          ? 'Local File'
                          : 'Simulated Demo'}
                        {' · '}
                        {formatDuration(item.durationSeconds)}
                        {' · '}
                        {item.interactionRating}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAnalysis(item.id)}
                      aria-label={`Delete ${item.title}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
