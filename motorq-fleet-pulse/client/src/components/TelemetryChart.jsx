import { useState } from 'react';

/**
 * Lightweight responsive SVG time-series chart supporting dual metrics and hover inspection.
 */
export function TelemetryChart({
  data = [],
  xKey = 'hourBucket',
  primaryKey = 'avgSpeedKmh',
  primaryLabel = 'Avg Speed (km/h)',
  primaryColor = '#14b8a6',
  secondaryKey = 'avgTempC',
  secondaryLabel = 'Avg Temp (°C)',
  secondaryColor = '#f59e0b',
  height = 220,
}) {
  const [hoverIdx, setHoverIdx] = useState(null);

  if (!data || data.length === 0) {
    return (
      <div style={{ padding: '32px 0', textAlign: 'center', color: 'var(--text-muted)' }}>
        No telemetry points in this time window.
      </div>
    );
  }

  const width = 760;
  const pad = { top: 18, right: 20, bottom: 28, left: 40 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const primaryVals = data.map((d) => Number(d[primaryKey] ?? 0));
  const secondaryVals = secondaryKey ? data.map((d) => Number(d[secondaryKey] ?? 0)) : [];
  const maxVal = Math.max(10, ...primaryVals, ...secondaryVals) * 1.12;
  const minVal = 0;

  const getX = (i) =>
    data.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (data.length - 1)) * plotW;
  const getY = (val) =>
    pad.top + plotH - ((val - minVal) / (maxVal - minVal || 1)) * plotH;

  const buildPath = (vals) =>
    vals.map((v, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(v).toFixed(1)}`).join(' ');

  const primaryPath = buildPath(primaryVals);
  const areaPath = `${primaryPath} L ${getX(data.length - 1).toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${getX(0).toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`;
  const secondaryPath = secondaryKey ? buildPath(secondaryVals) : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(minVal + (maxVal - minVal) * t));
  const labelIndices = [0, Math.floor((data.length - 1) / 2), data.length - 1].filter(
    (v, idx, arr) => arr.indexOf(v) === idx
  );

  const hovered = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', gap: 16, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 10, height: 3, background: primaryColor, display: 'inline-block' }} />
            {primaryLabel}
          </span>
          {secondaryKey && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 10, height: 3, background: secondaryColor, display: 'inline-block' }} />
              {secondaryLabel}
            </span>
          )}
        </div>
        {hovered && (
          <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--text)' }}>
            {new Date(hovered[xKey]).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
            {' · '}
            <span style={{ color: primaryColor }}>{hovered[primaryKey] ?? 'N/A'}</span>
            {secondaryKey && (
              <>
                {' · '}
                <span style={{ color: secondaryColor }}>{hovered[secondaryKey] ?? 'N/A'}</span>
              </>
            )}
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id={`grad-${primaryKey}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={primaryColor} stopOpacity="0.28" />
            <stop offset="100%" stopColor={primaryColor} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {yTicks.map((tick) => {
          const y = getY(tick);
          return (
            <g key={tick}>
              <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="rgba(148,163,184,0.14)" strokeDasharray="3 3" />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" fill="#94a3b8" fontSize="10">
                {tick}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill={`url(#grad-${primaryKey})`} />
        <path d={primaryPath} fill="none" stroke={primaryColor} strokeWidth="2.2" />
        {secondaryKey && (
          <path d={secondaryPath} fill="none" stroke={secondaryColor} strokeWidth="1.8" strokeDasharray="4 3" />
        )}

        {labelIndices.map((idx) => (
          <text
            key={idx}
            x={getX(idx)}
            y={height - 6}
            textAnchor={idx === 0 ? 'start' : idx === data.length - 1 ? 'end' : 'middle'}
            fill="#94a3b8"
            fontSize="10"
          >
            {new Date(data[idx][xKey]).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </text>
        ))}

        {hoverIdx !== null && (
          <g>
            <line
              x1={getX(hoverIdx)}
              x2={getX(hoverIdx)}
              y1={pad.top}
              y2={pad.top + plotH}
              stroke="rgba(241,245,249,0.28)"
            />
            <circle cx={getX(hoverIdx)} cy={getY(primaryVals[hoverIdx])} r="4" fill={primaryColor} />
            {secondaryKey && (
              <circle cx={getX(hoverIdx)} cy={getY(secondaryVals[hoverIdx])} r="3.5" fill={secondaryColor} />
            )}
          </g>
        )}

        {data.map((_, i) => {
          const sliceW = plotW / Math.max(1, data.length);
          return (
            <rect
              key={i}
              x={getX(i) - sliceW / 2}
              y={pad.top}
              width={sliceW}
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
