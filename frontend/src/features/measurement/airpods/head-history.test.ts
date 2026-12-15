import { afterEach, describe, expect, it } from 'vitest';
import { initialAirPodsView, useAirPods } from './airpods-link';
import { addReading, emptyHistory, HISTORY_MS, useHeadHistory } from './head-history';

afterEach(() => {
  useAirPods.setState(initialAirPodsView, true);
  useHeadHistory.setState(emptyHistory, true);
});

describe('AirPods head angle history', () => {
  it('keeps one minute of points, thinned to four a second', () => {
    let h = emptyHistory;
    for (let t = 0; t <= 70_000; t += 50) h = addReading(h, t, 10);
    expect(h.points[0].t).toBeGreaterThan(70_000 - HISTORY_MS);
    expect(h.points.length).toBeLessThanOrEqual(HISTORY_MS / 250 + 1);
    expect(h.count).toBe(281); // every 250 ms from 0 to 70 s
  });

  it('counts time at the high level, but not across a gap', () => {
    let h = emptyHistory;
    h = addReading(h, 0, 35);
    h = addReading(h, 1_000, 35); // 1 s high
    h = addReading(h, 6_000, 35); // 5 s gap: not counted
    h = addReading(h, 6_500, 10); // 0.5 s high
    h = addReading(h, 7_500, 10); // normal
    expect(h.highMs).toBe(1_500);
    expect(h.maxDeg).toBe(35);
    expect(h.sumDeg / h.count).toBe(25);
  });

  it('records only while streaming with a baseline, and starts over on a new baseline', () => {
    const base = { ...initialAirPodsView, status: 'streaming' as const, pitchChangeDeg: 12 };
    useAirPods.setState(base);
    expect(useHeadHistory.getState().count).toBe(0); // no baseline yet

    useAirPods.setState({ hasBaseline: true });
    expect(useHeadHistory.getState().count).toBe(1);

    useAirPods.setState({ hasBaseline: false, pitchChangeDeg: null });
    expect(useHeadHistory.getState()).toBe(emptyHistory);
  });
});
