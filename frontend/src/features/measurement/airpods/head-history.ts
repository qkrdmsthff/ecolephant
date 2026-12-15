import { policy } from '@ecolephant/ai';
import { create } from 'zustand';
import { useAirPods, type AirPodsView } from './airpods-link';

/**
 * The AirPods head angle over time, for the "자세 확인" card only: the last minute for the line,
 * and a few totals since the current AirPods baseline. Kept in this tab's memory, never sent to
 * the backend or stored. Gaps are left as gaps: nothing is filled in.
 */

export const HISTORY_MS = 60_000;
/** One point every 250 ms is plenty for a one-minute line (the helper sends 20–25 Hz). */
const STEP_MS = 250;
/** A longer pause than this breaks the line and is not counted as time. */
export const GAP_MS = 2_000;

export interface HeadPoint {
  t: number;
  deg: number;
}

export interface HeadHistory {
  points: HeadPoint[];
  /** Totals since the baseline: most bowed angle, time at the high level, mean angle. */
  maxDeg: number | null;
  highMs: number;
  sumDeg: number;
  count: number;
}

export const emptyHistory: HeadHistory = {
  points: [],
  maxDeg: null,
  highMs: 0,
  sumDeg: 0,
  count: 0,
};

/** Adds one reading at time `t` (ms). Readings closer than STEP_MS to the last point are skipped. */
export function addReading(history: HeadHistory, t: number, deg: number): HeadHistory {
  const last = history.points.at(-1);
  if (last && t - last.t < STEP_MS) return history;
  const dt = last ? t - last.t : 0;
  const counted = dt > 0 && dt <= GAP_MS;
  const high = counted && last!.deg >= policy.thresholds_deg.high;
  return {
    points: [...history.points.filter((p) => p.t > t - HISTORY_MS), { t, deg }],
    maxDeg: history.maxDeg === null ? deg : Math.max(history.maxDeg, deg),
    highMs: history.highMs + (high ? dt : 0),
    sumDeg: history.sumDeg + deg,
    count: history.count + 1,
  };
}

export const useHeadHistory = create<HeadHistory>(() => emptyHistory);

const now = () => (typeof performance === 'undefined' ? Date.now() : performance.now());

/** Follows the AirPods view: records while streaming with a baseline, starts over on a new one. */
export function followAirPods(view: AirPodsView, previous: AirPodsView) {
  const newBaseline =
    (view.hasBaseline && !previous.hasBaseline) || (view.calibrating && !previous.calibrating);
  if (newBaseline || !view.hasBaseline) {
    if (useHeadHistory.getState() !== emptyHistory) useHeadHistory.setState(emptyHistory, true);
    if (!view.hasBaseline) return;
  }
  if (view.status !== 'streaming' || view.calibrating || view.pitchChangeDeg === null) return;
  const next = addReading(useHeadHistory.getState(), now(), view.pitchChangeDeg);
  if (next !== useHeadHistory.getState()) useHeadHistory.setState(next, true);
}

useAirPods.subscribe(followAirPods);
