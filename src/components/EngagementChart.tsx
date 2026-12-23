import { useState } from 'react';
import type { TelemetryFrame } from '../types.ts';

interface EngagementChartProps {
  frames: TelemetryFrame[];
  showSpeaking?: boolean;
  height?: number;
}

export function EngagementChart({
  frames,
  showSpeaking = true,
  height = 250,
}: EngagementChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!frames.length) {
    return (
      <div className="flex h-56 items-center justify-center rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 text-sm text-neutral-500 dark:text-neutral-400">
        No telemetry frames recorded for this session yet.
      </div>
    );
  }

  const width = 760;
  const pad = { top: 20, right: 20, bottom: 30, left: 40 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxIdx = Math.max(1, frames.length - 1);
  const xFor = (i: number) => pad.left + (i / maxIdx) * plotW;
  const yFor = (val: number) => pad.top + ((100 - Math.max(0, Math.min(100, val))) / 100) * plotH;

  const linePath = (selector: (f: TelemetryFrame) => number) =>
    frames
      .map((f, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(selector(f)).toFixed(1)}`)
      .join(' ');

  const areaPath = (selector: (f: TelemetryFrame) => number) => {
    const start = `M ${xFor(0).toFixed(1)} ${(pad.top + plotH).toFixed(1)}`;
    const body = frames
      .map((f, i) => `L ${xFor(i).toFixed(1)} ${yFor(selector(f)).toFixed(1)}`)
      .join(' ');
    const end = `L ${xFor(frames.length - 1).toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`;
    return `${start} ${body} ${end}`;
  };

  const active = hoverIdx !== null ? frames[hoverIdx] : null;
  const yTicks = [100, 75, 50, 25, 0];

  return (
    <div className="relative w-full">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-4 rounded-sm bg-teal-600 dark:bg-teal-400" />
            Engagement
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-neutral-500 dark:border-neutral-400" />
            Attention
          </span>
          {showSpeaking && (
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-4 rounded-sm bg-blue-600/70 dark:bg-blue-400/70" />
              Speaking Ratio
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-500/20 border border-amber-500/40" />
            Q&amp;A Burst
          </span>
        </div>
        {active && (
          <div className="font-mono tabular-nums text-neutral-800 dark:text-neutral-100">
            Min {active.minuteOffset} ({active.phase}) · Eng {active.engagement}% · Att {active.attention}% · Spk {active.speakingRatio}%
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible select-none"
        role="img"
        aria-label="Classroom engagement and attention timeline"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="cpEngFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(15 118 110)" stopOpacity="0.18" />
            <stop offset="100%" stopColor="rgb(15 118 110)" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines */}
        {yTicks.map((tick) => {
          const y = yFor(tick);
          return (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                className="stroke-neutral-200 dark:stroke-neutral-800"
                strokeWidth="1"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-neutral-400 dark:fill-neutral-500 font-mono text-[10px] tabular-nums"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Q&A highlight bands */}
        {frames.map((frame, i) => {
          if (!frame.qaBurst) return null;
          const bandW = Math.max(10, plotW / maxIdx);
          return (
            <rect
              key={`qa-${frame.id}`}
              x={xFor(i) - bandW / 2}
              y={pad.top}
              width={bandW}
              height={plotH}
              className="fill-amber-500/12 dark:fill-amber-400/10"
            />
          );
        })}

        {/* Area & Series lines */}
        <path d={areaPath((f) => f.engagement)} fill="url(#cpEngFill)" />

        {showSpeaking && (
          <path
            d={linePath((f) => f.speakingRatio)}
            fill="none"
            className="stroke-blue-600/80 dark:stroke-blue-400/80"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
        )}

        <path
          d={linePath((f) => f.attention)}
          fill="none"
          className="stroke-neutral-500 dark:stroke-neutral-400"
          strokeWidth="1.75"
          strokeDasharray="4 4"
          strokeLinejoin="round"
        />

        <path
          d={linePath((f) => f.engagement)}
          fill="none"
          className="stroke-teal-700 dark:stroke-teal-400"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* X axis ticks */}
        {frames
          .filter((_, i) => i === 0 || i === frames.length - 1 || i % Math.max(1, Math.floor(frames.length / 6)) === 0)
          .map((frame) => {
            const idx = frames.indexOf(frame);
            return (
              <text
                key={`x-${frame.id}`}
                x={xFor(idx)}
                y={height - 8}
                textAnchor="middle"
                className="fill-neutral-400 dark:fill-neutral-500 font-mono text-[10px] tabular-nums"
              >
                {frame.minuteOffset}m
              </text>
            );
          })}

        {/* Hover vertical marker */}
        {hoverIdx !== null && (
          <g>
            <line
              x1={xFor(hoverIdx)}
              x2={xFor(hoverIdx)}
              y1={pad.top}
              y2={pad.top + plotH}
              className="stroke-neutral-400 dark:stroke-neutral-600"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <circle
              cx={xFor(hoverIdx)}
              cy={yFor(frames[hoverIdx].engagement)}
              r="4.5"
              className="fill-teal-700 dark:fill-teal-400 stroke-white dark:stroke-neutral-950"
              strokeWidth="2"
            />
            <circle
              cx={xFor(hoverIdx)}
              cy={yFor(frames[hoverIdx].attention)}
              r="3.5"
              className="fill-neutral-500 dark:fill-neutral-400 stroke-white dark:stroke-neutral-950"
              strokeWidth="1.5"
            />
          </g>
        )}

        {/* Invisible interactive hit zones */}
        {frames.map((frame, i) => {
          const hitW = plotW / maxIdx;
          return (
            <rect
              key={`hit-${frame.id}`}
              x={xFor(i) - hitW / 2}
              y={pad.top}
              width={hitW}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
            />
          );
        })}
      </svg>
    </div>
  );
}
