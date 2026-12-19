import { useId } from 'react'
import type { Ref } from 'react'
import { FONT_STACK, type PosterTheme, type TextTone, type TimelineLayout } from './model'

interface PosterProps {
  layout: TimelineLayout
  theme: PosterTheme
  label: string
  svgRef?: Ref<SVGSVGElement>
}

/**
 * Draws a laid-out timeline. Uses presentation attributes only (no CSS classes
 * inside the drawing) so the serialised SVG looks the same as the preview.
 */
export function Poster({ layout, theme, label, svgRef }: PosterProps) {
  const gradientId = `timeline-bg-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const { width, height } = layout
  const stops = theme.background

  const tone: Record<TextTone, string> = {
    strong: theme.text,
    muted: theme.muted,
    faint: theme.faint,
    accent: theme.accent,
    badge: theme.badgeText,
  }
  const fills = {
    work: theme.work,
    study: theme.study,
    accent: theme.accent,
    badge: theme.accent,
    milestone: theme.milestone,
    pulse: theme.pulse,
  }
  const strokes = { grid: theme.grid, axis: theme.axis, stem: theme.milestone }

  return (
    <svg
      ref={svgRef}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
      fontFamily={FONT_STACK}
      className="block h-auto w-full"
    >
      {stops.length > 1 ? (
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            {stops.map((color, index) => (
              <stop key={`${color}-${index}`} offset={index / (stops.length - 1)} stopColor={color} />
            ))}
          </linearGradient>
        </defs>
      ) : null}
      <rect width={width} height={height} fill={stops.length > 1 ? `url(#${gradientId})` : (stops[0] ?? '#ffffff')} />

      {layout.lines.map((line) => (
        <line
          key={line.key}
          x1={line.x1}
          y1={line.y1}
          x2={line.x2}
          y2={line.y2}
          stroke={strokes[line.tone]}
          strokeWidth={line.width}
          strokeLinecap="round"
          strokeDasharray={line.dashed ? `${line.width * 3} ${line.width * 3}` : undefined}
          strokeOpacity={line.tone === 'stem' ? 0.55 : line.tone === 'grid' ? 0.9 : 1}
        />
      ))}

      {layout.rects.map((rect) => (
        <rect
          key={rect.key}
          x={rect.x}
          y={rect.y}
          width={rect.width}
          height={rect.height}
          rx={rect.rx}
          fill={fills[rect.fill]}
        />
      ))}

      {layout.dots.map((dot) => (
        <circle
          key={dot.key}
          cx={dot.cx}
          cy={dot.cy}
          r={dot.r}
          fill={fills[dot.fill]}
          stroke={dot.ring > 0 ? theme.ring : undefined}
          strokeWidth={dot.ring > 0 ? dot.ring : undefined}
        />
      ))}

      {layout.texts.map((text) => (
        <text
          key={text.key}
          x={text.x}
          y={text.y}
          fontSize={text.size}
          fontWeight={text.weight}
          textAnchor={text.anchor}
          fill={tone[text.tone]}
        >
          {text.text}
        </text>
      ))}
    </svg>
  )
}

export default Poster
