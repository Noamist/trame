import { useId, useState } from 'react';
import type { Act, Chapter } from '../types';
import { cx, smoothPath, sortedChapters, truncate } from '../lib/utils';

interface TensionChartProps {
  chapters: Chapter[];
  acts: Act[];
  compact?: boolean;
  onSelect?: (chapterId: string) => void;
}

const TENSION_WORDS = ['', 'Calme', 'Doux', 'Relance', 'Fort', 'Pic'];

interface Point {
  x: number;
  y: number;
  tension: number;
}

export function TensionChart({ chapters, acts, compact = false, onSelect }: TensionChartProps) {
  const rawId = useId();
  const gradId = rawId.replace(/[^a-zA-Z0-9]/g, '');
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const sorted = sortedChapters(chapters);
  if (sorted.length === 0) return null;

  const W = compact ? 640 : 1000;
  const H = compact ? 190 : 400;
  const left = compact ? 16 : 64;
  const right = compact ? 16 : 36;
  const top = compact ? 18 : 46;
  const bottom = compact ? 18 : 74;
  const usableW = W - left - right;
  const usableH = H - top - bottom;
  const n = sorted.length;

  const xFor = (index: number) => (n === 1 ? left + usableW / 2 : left + (index * usableW) / (n - 1));
  const yFor = (tension: number) => top + ((5 - tension) / 4) * usableH;

  const points: Point[] = sorted.map((chapter, index) => ({
    x: xFor(index),
    y: yFor(chapter.tension),
    tension: chapter.tension,
  }));
  const linePath = smoothPath(points);
  const areaPath = `${linePath} L ${points[n - 1].x} ${top + usableH} L ${points[0].x} ${top + usableH} Z`;

  const actColorFor = (chapter: Chapter) => acts.find((act) => act.id === chapter.actId)?.color ?? '#C4512F';

  // Consecutive groups of chapters belonging to the same act.
  const groups: Array<{ id: string; title: string; color: string; start: number; end: number }> = [];
  sorted.forEach((chapter, index) => {
    const act = acts.find((a) => a.id === chapter.actId);
    const id = act?.id ?? 'none';
    const last = groups[groups.length - 1];
    if (last && last.id === id) {
      last.end = index;
    } else {
      groups.push({
        id,
        title: act?.title ?? 'Récit',
        color: act?.color ?? '#C4512F',
        start: index,
        end: index,
      });
    }
  });

  const hovered = hoverIndex !== null && !compact ? sorted[hoverIndex] : null;
  const hoveredPoint = hoverIndex !== null && !compact ? points[hoverIndex] : null;
  const showAllLabels = n <= 14;
  const maxChars = n > 10 ? 10 : 16;

  return (
    <div className={cx('tension-chart-wrap', compact && 'compact')}>
      <svg
        className="tension-chart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Courbe de tension sur ${n} scènes`}
      >
        <defs>
          <linearGradient id={`${gradId}-line`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#C4512F" />
            <stop offset="52%" stopColor="#B4822E" />
            <stop offset="100%" stopColor="#6D4A7A" />
          </linearGradient>
          <linearGradient id={`${gradId}-area`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#C4512F" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#C4512F" stopOpacity="0.015" />
          </linearGradient>
        </defs>

        {!compact &&
          groups.map((group) => {
            const x0 = group.start === 0 ? left - 16 : (xFor(group.start - 1) + xFor(group.start)) / 2;
            const x1 = group.end === n - 1 ? W - right + 16 : (xFor(group.end) + xFor(group.end + 1)) / 2;
            const center = (x0 + x1) / 2;
            return (
              <g key={`${group.id}-${group.start}`}>
                <rect
                  x={x0 + 3}
                  y={top - 14}
                  width={Math.max(0, x1 - x0 - 6)}
                  height={usableH + 28}
                  rx={18}
                  fill={group.color}
                  opacity={0.065}
                />
                {x1 - x0 > 118 && (
                  <text
                    x={center}
                    y={top - 25}
                    textAnchor="middle"
                    className="chart-act-label"
                    fill={group.color}
                  >
                    {truncate(group.title, 28).toUpperCase()}
                  </text>
                )}
              </g>
            );
          })}

        {(compact ? [1, 3, 5] : [1, 2, 3, 4, 5]).map((tension) => (
          <g key={tension}>
            <line
              x1={left}
              x2={W - right}
              y1={yFor(tension)}
              y2={yFor(tension)}
              stroke="#DED6C6"
              strokeWidth="1"
              strokeDasharray={tension === 1 ? undefined : '3 6'}
            />
            {!compact && (
              <text x={left - 14} y={yFor(tension) + 4} textAnchor="end" className="chart-axis-label">
                {tension} · {TENSION_WORDS[tension]}
              </text>
            )}
          </g>
        ))}

        <path d={areaPath} fill={`url(#${gradId}-area)`} />
        <path
          d={linePath}
          fill="none"
          stroke={`url(#${gradId}-line)`}
          strokeWidth={compact ? 2.6 : 3.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {points.map((point, index) => {
          const chapter = sorted[index];
          const color = actColorFor(chapter);
          const isHover = hoverIndex === index;
          return (
            <g
              key={chapter.id}
              className={cx('chart-point', !compact && 'interactive')}
              tabIndex={compact ? undefined : 0}
              role={compact ? undefined : 'button'}
              aria-label={compact ? undefined : `${chapter.title}, tension ${chapter.tension} sur 5`}
              onMouseEnter={() => !compact && setHoverIndex(index)}
              onMouseLeave={() => !compact && setHoverIndex(null)}
              onFocus={() => !compact && setHoverIndex(index)}
              onBlur={() => !compact && setHoverIndex(null)}
              onClick={() => !compact && onSelect?.(chapter.id)}
              onKeyDown={(event) => {
                if (!compact && (event.key === 'Enter' || event.key === ' ')) {
                  event.preventDefault();
                  onSelect?.(chapter.id);
                }
              }}
            >
              {!compact && <circle cx={point.x} cy={point.y} r={22} fill="transparent" />}
              {(isHover || hoverIndex === null) && !compact && (
                <circle cx={point.x} cy={point.y} r={isHover ? 13 : 10} fill={color} opacity={isHover ? 0.2 : 0.1} />
              )}
              <circle
                cx={point.x}
                cy={point.y}
                r={compact ? 4 : isHover ? 7.5 : 6}
                fill="#FFFDF8"
                stroke={color}
                strokeWidth={compact ? 2.6 : 3.2}
              />
              {!compact && showAllLabels && (
                <>
                  <text x={point.x} y={H - 38} textAnchor="middle" className="chart-x-index">
                    {String(index + 1).padStart(2, '0')}
                  </text>
                  <text x={point.x} y={H - 20} textAnchor="middle" className="chart-x-label">
                    {truncate(chapter.title, maxChars)}
                  </text>
                </>
              )}
              {!compact && !showAllLabels && index % 2 === 0 && (
                <>
                  <text x={point.x} y={H - 38} textAnchor="middle" className="chart-x-index">
                    {String(index + 1).padStart(2, '0')}
                  </text>
                  <text x={point.x} y={H - 20} textAnchor="middle" className="chart-x-label">
                    {truncate(chapter.title, 10)}
                  </text>
                </>
              )}
            </g>
          );
        })}
        {!compact && n > 1 && (
          <text x={left} y={H - 6} className="chart-caption">
            Avancement dans le récit →
          </text>
        )}
      </svg>

      {!compact && hovered && hoveredPoint && (
        <div
          className="chart-tooltip"
          style={{
            left: `${(hoveredPoint.x / W) * 100}%`,
            top: `${(hoveredPoint.y / H) * 100}%`,
          }}
        >
          <span className="chart-tooltip-kicker" style={{ color: actColorFor(hovered) }}>
            Scène {String(sorted.indexOf(hovered) + 1).padStart(2, '0')} · Tension {hovered.tension}/5
          </span>
          <strong>{hovered.title}</strong>
          {hovered.summary && <p>{truncate(hovered.summary, 112)}</p>}
          {onSelect && <em>Cliquer pour ouvrir la scène</em>}
        </div>
      )}
    </div>
  );
}
