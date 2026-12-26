import type { ColorValue } from 'react-native'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { colors } from '../../theme.ts'

// Line icons on a 24 × 24 grid.
type Props = { size?: number; color?: ColorValue }

const line = { strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const

// One icon made of a single line.
function Line({ d, size = 24, color = colors.pine }: Props & { d: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={d} stroke={color} {...line} />
    </Svg>
  )
}

export function TodayIcon({ size = 24, color = colors.pine }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={9} stroke={color} {...line} />
      <Path d="M10 8.5 L15.5 12 L10 15.5 Z" fill={color} />
    </Svg>
  )
}

export function TasksIcon({ size = 24, color = colors.pine }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={3.5} y={3.5} width={17} height={17} rx={3} stroke={color} {...line} />
      <Path d="M8 12 L11 15 L16.5 9" stroke={color} {...line} />
    </Svg>
  )
}

export function ProjectsIcon(props: Props) {
  return <Line {...props} d="M3.5 7 L9.5 7 L11.5 9 L20.5 9 L20.5 19 L3.5 19 Z" />
}

export function MoreIcon(props: Props) {
  return <Line {...props} d="M4 7 L20 7 M4 12 L20 12 M4 17 L20 17" />
}

export function FocusIcon(props: Props) {
  return <Line {...props} d="M4 9 L4 4 L9 4 M15 4 L20 4 L20 9 M20 15 L20 20 L15 20 M9 20 L4 20 L4 15" />
}

export function ReviewIcon(props: Props) {
  return <Line {...props} d="M8 5 L6 5 L6 20 L18 20 L18 5 L16 5 M9 3.5 L15 3.5 L15 6.5 L9 6.5 Z M9 11 L15 11 M9 15 L13 15" />
}

export function BreakIcon(props: Props) {
  return <Line {...props} d="M5 9 L16 9 L16 14 A 5 5 0 0 1 11 19 L10 19 A 5 5 0 0 1 5 14 Z M16 10 L18 10 A 2 2 0 0 1 18 15 L16 15 M8 3 L8 6 M12 3 L12 6" />
}

export function RoutineIcon(props: Props) {
  return <Line {...props} d="M12 4 L20 8 L12 12 L4 8 Z M4 12 L12 16 L20 12 M4 16 L12 20 L20 16" />
}

export function MatrixIcon(props: Props) {
  return <Line {...props} d="M4 4 L20 4 L20 20 L4 20 Z M12 4 L12 20 M4 12 L20 12" />
}

export function SettingsIcon(props: Props) {
  return <Line {...props} d="M4 7 L12 7 M18 7 L20 7 M4 17 L6 17 M12 17 L20 17 M15 4.5 L15 9.5 M9 14.5 L9 19.5" />
}

export function PlusIcon(props: Props) {
  return <Line {...props} d="M12 5 L12 19 M5 12 L19 12" />
}

export function MinusIcon(props: Props) {
  return <Line {...props} d="M5 12 L19 12" />
}

export function CheckIcon(props: Props) {
  return <Line {...props} d="M5 12.5 L10 17.5 L19 7" />
}

export function ArrowIcon(props: Props) {
  return <Line {...props} d="M9 5 L16 12 L9 19" />
}

export function UndoIcon(props: Props) {
  return <Line {...props} d="M8 5 L4 9 L8 13 M4 9 L14 9 A 5 5 0 0 1 14 19 L9 19" />
}

export function CloseIcon(props: Props) {
  return <Line {...props} d="M6 6 L18 18 M18 6 L6 18" />
}

// Something you can take hold of.
export function GripIcon({ size = 24, color = colors.muted }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {[6, 12, 18].map((y) => (
        <Path key={y} d={`M9 ${y} L9 ${y} M15 ${y} L15 ${y}`} stroke={color} strokeWidth={3.4} strokeLinecap="round" />
      ))}
    </Svg>
  )
}

export function FilterIcon(props: Props) {
  return <Line {...props} d="M4 6 L20 6 M7 12 L17 12 M10 18 L14 18" />
}

export function PlayIcon({ size = 24, color = colors.pine }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M7 4.5 L19.5 12 L7 19.5 Z" fill={color} />
    </Svg>
  )
}

export function PauseIcon({ size = 24, color = colors.pine }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={6} y={5} width={4} height={14} rx={1} fill={color} />
      <Rect x={14} y={5} width={4} height={14} rx={1} fill={color} />
    </Svg>
  )
}
