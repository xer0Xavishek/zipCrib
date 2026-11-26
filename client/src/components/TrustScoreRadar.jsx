/**
 * TrustScoreRadar — SVG 4-axis radar chart for ZipCrib category ratings.
 *
 * Axes (clockwise from top):
 *   1. Cleanliness (top)
 *   2. Security (right)
 *   3. Communication (bottom)
 *   4. Punctuality (left)
 *
 * Why: draws a crisp vector chart without pulling in a heavy charting library,
 * matching the Sentinel-inspired Trust Score radar motif in the Solarized sage palette.
 *
 * @param {object} props
 * @param {number} [props.cleanliness=0] - Rating from 0 to 5.
 * @param {number} [props.security=0] - Rating from 0 to 5.
 * @param {number} [props.communication=0] - Rating from 0 to 5.
 * @param {number} [props.punctuality=0] - Rating from 0 to 5.
 * @param {number} [props.size=260] - SVG width & height in pixels.
 * @param {string} [props.className=''] - Extra Tailwind classes.
 */
export default function TrustScoreRadar({
  cleanliness = 0,
  security = 0,
  communication = 0,
  punctuality = 0,
  size = 260,
  className = '',
}) {
  const maxScore = 5;
  const center = 140; // Coordinate space is fixed 280x280 so labels never clip
  const radius = 82;

  const clamp = (n) => Math.max(0, Math.min(maxScore, Number(n) || 0));

  // Four orthogonal directions: top, right, bottom, left
  const axes = [
    { key: 'cleanliness', label: 'Cleanliness', value: clamp(cleanliness), dx: 0, dy: -1, anchor: 'middle', labelOffset: { x: 0, y: -16 } },
    { key: 'security', label: 'Security', value: clamp(security), dx: 1, dy: 0, anchor: 'start', labelOffset: { x: 10, y: 4 } },
    { key: 'communication', label: 'Communication', value: clamp(communication), dx: 0, dy: 1, anchor: 'middle', labelOffset: { x: 0, y: 20 } },
    { key: 'punctuality', label: 'Punctuality', value: clamp(punctuality), dx: -1, dy: 0, anchor: 'end', labelOffset: { x: -10, y: 4 } },
  ];

  // Helper to turn a score (0-5) along an axis into an [x, y] coordinate
  const pointFor = (axis, score) => {
    const ratio = score / maxScore;
    return [
      center + axis.dx * radius * ratio,
      center + axis.dy * radius * ratio,
    ];
  };

  const ringLevels = [1, 2, 3, 4, 5];
  const dataPoints = axes.map((axis) => pointFor(axis, axis.value));
  const polygonPoints = dataPoints.map(([x, y]) => `${x},${y}`).join(' ');

  return (
    <div className={`inline-flex flex-col items-center ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 280 280"
        role="img"
        aria-label={`Trust Score radar: Cleanliness ${clamp(cleanliness)}, Security ${clamp(security)}, Communication ${clamp(communication)}, Punctuality ${clamp(punctuality)} out of 5`}
        className="overflow-visible"
      >
        {/* Concentric diamond grid rings (levels 1 to 5) */}
        {ringLevels.map((level) => {
          const pts = axes
            .map((axis) => pointFor(axis, level).join(','))
            .join(' ');
          return (
            <polygon
              key={level}
              points={pts}
              fill={level === 5 ? '#FDF6E3' : 'none'}
              fillOpacity={level === 5 ? 0.5 : 0}
              stroke="#EEE8D5"
              strokeWidth={level === 5 ? 1.5 : 1}
            />
          );
        })}

        {/* Axis spoke lines */}
        {axes.map((axis) => {
          const [ex, ey] = pointFor(axis, maxScore);
          return (
            <line
              key={axis.key}
              x1={center}
              y1={center}
              x2={ex}
              y2={ey}
              stroke="#EEE8D5"
              strokeWidth="1.25"
            />
          );
        })}

        {/* Data polygon */}
        <polygon
          points={polygonPoints}
          fill="#9CAF88"
          fillOpacity="0.45"
          stroke="#4F6F4B"
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {/* Vertex dots */}
        {dataPoints.map(([x, y], idx) => (
          <circle
            key={axes[idx].key}
            cx={x}
            cy={y}
            r="4"
            fill="#4F6F4B"
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />
        ))}

        {/* Axis labels + numeric values */}
        {axes.map((axis) => {
          const [ex, ey] = pointFor(axis, maxScore);
          const lx = ex + axis.labelOffset.x;
          const ly = ey + axis.labelOffset.y;
          return (
            <g key={`${axis.key}-label`}>
              <text
                x={lx}
                y={ly}
                textAnchor={axis.anchor}
                className="fill-heading text-[11px] font-medium font-sans"
              >
                {axis.label}
              </text>
              <text
                x={lx}
                y={ly + 13}
                textAnchor={axis.anchor}
                className="fill-primary text-[11px] font-semibold font-sans"
              >
                {axis.value.toFixed(1)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
