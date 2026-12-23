import type { AudioAnalysisRecord } from '../types/classpulse.ts';

/**
 * Local Audio Processing Adapter
 *
 * Ready for future local DSP / on-device audio model integration (e.g., WebAssembly VAD
 * or Whisper/Yamnet local inference). In this prototype:
 * - Uploaded files are decoded strictly in-browser via Web Audio API (zero server uploads).
 * - Acoustic waveform bars reflect real local amplitude envelopes when decoded or live-recorded.
 * - Interaction metrics (turn count, speech activity label, summary) are explicitly SIMULATED.
 */

export async function analyzeLocalAudioFile(file: File): Promise<AudioAnalysisRecord> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

  let durationSeconds = Math.max(10, Math.round(file.size / 16000));
  let sampleRate = 44100;
  let waveformBars: number[] = [];
  let peakLevel = 68;
  let avgEnergy = 48;

  if (AudioCtx) {
    const ctx = new AudioCtx();
    try {
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      durationSeconds = Math.max(1, Math.round(decoded.duration));
      sampleRate = decoded.sampleRate;
      const channel = decoded.getChannelData(0);
      const barCount = 56;
      const blockSize = Math.max(1, Math.floor(channel.length / barCount));
      let globalPeak = 0;
      let rmsSum = 0;

      waveformBars = Array.from({ length: barCount }, (_, b) => {
        const start = b * blockSize;
        const end = Math.min(channel.length, start + blockSize);
        let sumSq = 0;
        let blockPeak = 0;
        for (let i = start; i < end; i++) {
          const v = Math.abs(channel[i]);
          if (v > blockPeak) blockPeak = v;
          sumSq += channel[i] * channel[i];
        }
        if (blockPeak > globalPeak) globalPeak = blockPeak;
        const rms = Math.sqrt(sumSq / Math.max(1, end - start));
        rmsSum += rms;
        return Math.min(100, Math.max(6, Math.round(rms * 240)));
      });

      peakLevel = Math.min(100, Math.round(globalPeak * 100));
      avgEnergy = Math.min(100, Math.round((rmsSum / barCount) * 210));
    } catch {
      // Fallback waveform if browser cannot decode a specific container format
      waveformBars = buildSimulatedWaveform(file.name.length + file.size);
    } finally {
      await ctx.close().catch(() => {});
    }
  } else {
    waveformBars = buildSimulatedWaveform(file.size);
  }

  return buildSimulatedAnalysisRecord({
    title: file.name,
    sourceType: 'file-upload',
    durationSeconds,
    sampleRate,
    peakLevel,
    avgEnergy,
    waveformBars,
  });
}

export function buildSimulatedWaveform(seed: number, barCount = 56): number[] {
  return Array.from({ length: barCount }, (_, i) => {
    const envelope = Math.sin((i / barCount) * Math.PI) * 0.45 + 0.55;
    const wave = Math.abs(Math.sin(i * 0.42 + seed) * 0.6 + Math.cos(i * 0.93 + seed * 0.7) * 0.4);
    return Math.min(96, Math.max(8, Math.round(wave * envelope * 98)));
  });
}

export function buildSimulatedAnalysisRecord(params: {
  title: string;
  sourceType: 'live-mic' | 'file-upload' | 'simulated-demo';
  durationSeconds: number;
  sampleRate?: number;
  peakLevel: number;
  avgEnergy: number;
  waveformBars: number[];
}): AudioAnalysisRecord {
  const activeBars = params.waveformBars.filter((v) => v >= 22).length;
  const speechActivityPercent = Math.min(
    94,
    Math.max(12, Math.round((activeBars / Math.max(1, params.waveformBars.length)) * 100))
  );
  const silencePercent = Math.max(6, 100 - speechActivityPercent);

  // Estimate simulated speaking turns via upward threshold crossings on the envelope
  let crossings = 0;
  for (let i = 1; i < params.waveformBars.length; i++) {
    if (params.waveformBars[i - 1] < 32 && params.waveformBars[i] >= 32) {
      crossings += 1;
    }
  }
  const turnCount = Math.max(1, crossings + Math.round(params.durationSeconds / 45));

  let interactionRating: AudioAnalysisRecord['interactionRating'] = 'Balanced';
  if (speechActivityPercent < 25) interactionRating = 'Quiet Session';
  else if (turnCount >= 11 && speechActivityPercent >= 50) interactionRating = 'High Interaction';
  else if (turnCount <= 5 && speechActivityPercent >= 65) interactionRating = 'Mostly Lecture';

  const summaryMap: Record<AudioAnalysisRecord['interactionRating'], string> = {
    'High Interaction':
      'Simulated estimate: frequent amplitude transitions indicate lively turn-taking. Replace this module with a local diarization model for speaker separation.',
    Balanced:
      'Simulated estimate: steady speech activity with natural pauses suitable for Q&A and comprehension checks.',
    'Mostly Lecture':
      'Simulated estimate: sustained energy with fewer pauses suggests extended instructor explanation. Consider adding a structured prompt.',
    'Quiet Session':
      'Simulated estimate: low overall acoustic energy detected. Verify microphone gain or review whether the clip covers independent work time.',
  };

  return {
    id: `AUD-${Date.now().toString().slice(-5)}`,
    title: params.title,
    createdAt: new Date().toISOString(),
    sourceType: params.sourceType,
    durationSeconds: Math.max(1, params.durationSeconds),
    sampleRate: params.sampleRate ?? 44100,
    peakLevel: params.peakLevel,
    avgEnergy: params.avgEnergy,
    speechActivityPercent,
    silencePercent,
    turnCount,
    interactionRating,
    waveformBars: params.waveformBars,
    summary: summaryMap[interactionRating],
    isSimulatedAnalysis: true,
  };
}

export function formatDuration(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
