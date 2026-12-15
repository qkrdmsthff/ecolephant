import { policy } from '@ecolephant/ai';
import type { CSSProperties } from 'react';
import { airpodsHelperEnabled, headAngleText, useAirPods } from './airpods-link';
import { GAP_MS, HISTORY_MS, useHeadHistory, type HeadHistory } from './head-history';

/**
 * "자세 확인" card: the head angle AirPods measure against the AirPods baseline, drawn as a side
 * view of a head that bows around the neck over a 0–60° arc split into the policy's normal /
 * caution / high bands. A view only: connecting and the baseline are on the standard posture page.
 *
 * Shown once the AirPods path is on for the tab (connected, or `?airpods=helper`). The angle is
 * the signed pitch change (head up negative); nothing is drawn when there is no value.
 */

const { caution, high } = policy.thresholds_deg;
/** Arc end, in degrees of bowing. */
const ARC_END = 60;
/** How far the drawn head turns: lifting up to 30°, bowing up to the arc end. */
const clampTilt = (deg: number) => Math.max(-30, Math.min(ARC_END, deg));

const PIVOT = { x: 58, y: 156 };
const ARC_R = 122;

/** A point on a circle around the neck, `deg` clockwise from straight up. */
function polar(deg: number, r: number) {
  const rad = (deg * Math.PI) / 180;
  return { x: PIVOT.x + r * Math.sin(rad), y: PIVOT.y - r * Math.cos(rad) };
}

function arc(from: number, to: number) {
  const a = polar(from, ARC_R);
  const b = polar(to, ARC_R);
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} A ${ARC_R} ${ARC_R} 0 0 1 ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

export type HeadLevel = 'normal' | 'caution' | 'high';

/** Level of a signed angle: lifting the head counts as normal. */
export function headLevel(deg: number): HeadLevel {
  return deg >= high ? 'high' : deg >= caution ? 'caution' : 'normal';
}

const levelText: Record<HeadLevel, string> = { normal: '정상', caution: '주의', high: '높음' };

/**
 * Side profile facing right (back of the head, forehead, nose, chin, neck), drawn upright with
 * the neck base at the pivot.
 */
const PROFILE =
  'M -13 0 L -13 -30 C -32 -38 -38 -64 -30 -82 C -20 -104 14 -110 32 -92 ' +
  'C 39 -85 41 -77 40 -70 L 48 -58 C 50 -55 48 -52 44 -52 L 42 -52 L 42 -45 ' +
  'C 42 -38 36 -34 27 -34 L 15 -34 L 15 0 Z';

function Head({ className }: { className: string }) {
  return (
    <g className={className} transform={`translate(${PIVOT.x} ${PIVOT.y})`}>
      <path d={PROFILE} />
      <circle className="head-ear" cx={0} cy={-62} r={6} />
    </g>
  );
}

/** The trend chart's vertical range, in degrees (head up below 0). */
const TREND_MIN = -15;
const TREND_MAX = 60;
const TREND_W = 300;
const TREND_H = 84;

const trendY = (deg: number) =>
  ((TREND_MAX - Math.max(TREND_MIN, Math.min(TREND_MAX, deg))) / (TREND_MAX - TREND_MIN)) * TREND_H;

/** The last minute of the angle over the normal / caution / high bands; gaps break the line. */
function HeadTrend({ points }: { points: HeadHistory['points'] }) {
  const end = points.at(-1)?.t ?? 0;
  const x = (t: number) => ((t - (end - HISTORY_MS)) / HISTORY_MS) * TREND_W;
  let d = '';
  points.forEach((p, i) => {
    const gap = i === 0 || p.t - points[i - 1].t > GAP_MS;
    d += `${gap ? 'M' : 'L'} ${x(p.t).toFixed(1)} ${trendY(p.deg).toFixed(1)} `;
  });
  const last = points.at(-1);
  return (
    <figure className="head-trend">
      <div className="head-trend-plot">
        <svg
          viewBox={`0 0 ${TREND_W} ${TREND_H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label="최근 1분 고개 각도 흐름"
        >
          <rect className="head-band is-high" x={0} y={0} width={TREND_W} height={trendY(high)} />
          <rect
            className="head-band is-caution"
            x={0}
            y={trendY(high)}
            width={TREND_W}
            height={trendY(caution) - trendY(high)}
          />
          <rect
            className="head-band is-normal"
            x={0}
            y={trendY(caution)}
            width={TREND_W}
            height={TREND_H - trendY(caution)}
          />
          <line className="head-zero" x1={0} x2={TREND_W} y1={trendY(0)} y2={trendY(0)} />
          {d && <path className="head-trend-line" d={d} vectorEffect="non-scaling-stroke" />}
        </svg>
        {last && (
          <span
            className="head-trend-dot"
            style={{ top: `${(trendY(last.deg) / TREND_H) * 100}%` }}
            aria-hidden="true"
          />
        )}
      </div>
      <figcaption>
        <span>1분 전</span>
        <span>지금</span>
      </figcaption>
    </figure>
  );
}

function secondsText(ms: number) {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}초` : `${Math.floor(s / 60)}분 ${s % 60}초`;
}

const signedDeg = (deg: number) => `${deg < 0 ? '−' : ''}${Math.abs(Math.round(deg))}°`;

export function AirPodsHeadCard() {
  const view = useAirPods();
  const history = useHeadHistory();
  if (view.status === 'off' && !airpodsHelperEnabled()) return null;

  const streaming = view.status === 'streaming';
  const deg = streaming && view.hasBaseline ? view.pitchChangeDeg : null;
  const level = deg === null ? null : headLevel(deg);
  const angle = deg === null ? null : headAngleText(deg);

  const message =
    view.status === 'off' || view.status === 'error'
      ? '표준 자세 등록에서 AirPods 도우미를 연결하면 여기서 고개 각도를 볼 수 있어요.'
      : view.status === 'sensor_lost'
        ? 'AirPods 신호가 없어요. 양쪽을 귀에 끼우고 소리 출력을 AirPods로 골라 주세요.'
        : !streaming
          ? 'AirPods 도우미에 연결하는 중이에요.'
          : !view.hasBaseline
            ? '표준 자세 등록에서 기준을 잡으면 그 자세를 0°로 두고 각도를 보여 드려요.'
            : null;

  const caution0 = polar(caution, ARC_R);
  const high0 = polar(high, ARC_R);

  return (
    <section
      className={`panel head-card level-${level ?? 'none'}`}
      aria-label="AirPods 고개 각도"
      data-testid="airpods-head-card"
    >
      <div className="head-card-figure">
        <svg
          viewBox="0 0 200 170"
          role="img"
          aria-label={angle ? `${angle.label} ${angle.value}` : '각도 없음'}
        >
          <path className="head-arc is-normal" d={arc(0, caution)} />
          <path className="head-arc is-caution" d={arc(caution, high)} />
          <path className="head-arc is-high" d={arc(high, ARC_END)} />
          <text className="head-arc-tick" x={caution0.x + 6} y={caution0.y - 4}>
            {caution}°
          </text>
          <text className="head-arc-tick" x={high0.x + 6} y={high0.y}>
            {high}°
          </text>
          <Head className="head-ghost" />
          {deg !== null && (
            <g
              className="head-live"
              style={
                {
                  transform: `rotate(${clampTilt(deg)}deg)`,
                  transformOrigin: `${PIVOT.x}px ${PIVOT.y}px`,
                } as CSSProperties
              }
            >
              <Head className="head-shape" />
            </g>
          )}
        </svg>
      </div>

      <div className="head-card-body">
        <h2>AirPods로 본 고개 각도</h2>
        {angle && level ? (
          <>
            <div className="head-card-now">
              <p className="head-card-value" role="status">
                <strong>{angle.value}</strong>
                <span>{angle.label}</span>
              </p>
              <p className={`head-card-level level-${level}`}>{levelText[level]}</p>
            </div>
            <HeadTrend points={history.points} />
            <dl className="head-stats" aria-label="기준을 잡은 뒤부터">
              <div>
                <dt>가장 많이 숙임</dt>
                <dd>
                  {history.maxDeg === null ? '–' : `${Math.max(0, Math.round(history.maxDeg))}°`}
                </dd>
              </div>
              <div>
                <dt>높음이었던 시간</dt>
                <dd>{secondsText(history.highMs)}</dd>
              </div>
              <div>
                <dt>평균 각도</dt>
                <dd>{history.count === 0 ? '–' : signedDeg(history.sumDeg / history.count)}</dd>
              </div>
            </dl>
            <p className="head-card-note">
              표준 자세를 0°로 두고 잰 각도예요. 아래 세 칸은 기준을 잡은 뒤부터 센 값이에요.
            </p>
          </>
        ) : (
          <p className="head-card-note" role="status">
            {message}
          </p>
        )}
      </div>
    </section>
  );
}
