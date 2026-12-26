import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg'
import type { Scene as SceneName } from '../../schema.ts'
import { scenes } from '../../theme.ts'

// The view behind Focus, drawn on a 400 × 800 grid that is cropped to fit.
export function Scene({ scene }: { scene: SceneName }) {
  const { far, near } = scenes.find((item) => item.scene === scene) ?? scenes[0]
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id={'sky-' + scene} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={far} />
            <Stop offset="0.75" stopColor={near} />
          </LinearGradient>
        </Defs>
        <Rect width={400} height={800} fill={`url(#sky-${scene})`} />
        {view(scene, near)}
      </Svg>
    </View>
  )
}

function view(scene: SceneName, near: string): ReactNode {
  if (scene === 'forest') return <Forest near={near} />
  if (scene === 'rain') return <Rain near={near} />
  if (scene === 'ocean') return <Ocean near={near} />
  return <Quiet near={near} />
}

function Quiet({ near }: { near: string }) {
  return (
    <>
      <Circle cx={285} cy={190} r={62} fill="#FFFFFF" opacity={0.3} />
      <Path d="M0 470 C 90 380 190 400 260 450 S 380 480 400 440 L400 800 L0 800 Z" fill={near} opacity={0.45} />
      <Path d="M0 590 C 120 500 230 570 400 520 L400 800 L0 800 Z" fill={near} opacity={0.75} />
      <Path d="M0 700 C 130 630 260 690 400 650 L400 800 L0 800 Z" fill={near} />
    </>
  )
}

// Three rows of pines, the nearest the darkest.
function Forest({ near }: { near: string }) {
  const rows = [
    { base: 520, size: 52, step: 44, shade: 0.4 },
    { base: 640, size: 78, step: 64, shade: 0.7 },
    { base: 800, size: 120, step: 96, shade: 1 },
  ]
  return (
    <>
      <Circle cx={110} cy={170} r={46} fill="#FFFFFF" opacity={0.28} />
      {rows.map((row) => (
        <Path key={row.base} d={pines(row)} fill={near} opacity={row.shade} />
      ))}
    </>
  )
}

function pines({ base, size, step }: { base: number; size: number; step: number }) {
  let path = `M0 ${base - size * 0.3} L0 800 L400 800 L400 ${base - size * 0.3} Z`
  for (let x = 0, i = 0; x <= 400 + step; x += step, i++) {
    const height = size * (1.7 + (i % 3) * 0.35)
    const top = base - height
    const half = size * 0.42
    path += ` M${x} ${top} L${x + half * 0.6} ${top + height * 0.45} L${x + half * 0.35} ${top + height * 0.45} L${x + half} ${base} L${x - half} ${base} L${x - half * 0.35} ${top + height * 0.45} L${x - half * 0.6} ${top + height * 0.45} Z`
  }
  return path
}

function Rain({ near }: { near: string }) {
  const drops = Array.from({ length: 70 }, (_, i) => ({ x: (i * 67) % 420, y: (i * 131) % 760, length: 16 + (i % 4) * 9 }))
  return (
    <>
      <Path d="M0 610 L60 610 L60 560 L120 560 L120 620 L170 620 L170 530 L240 530 L240 600 L300 600 L300 570 L400 570 L400 800 L0 800 Z" fill={near} opacity={0.8} />
      {drops.map((drop, i) => (
        <Line key={i} x1={drop.x} y1={drop.y} x2={drop.x - drop.length * 0.25} y2={drop.y + drop.length} stroke="#FFFFFF" strokeWidth={1.6} strokeLinecap="round" opacity={0.3} />
      ))}
    </>
  )
}

function Ocean({ near }: { near: string }) {
  const waves = [430, 500, 580, 670]
  return (
    <>
      <Circle cx={200} cy={400} r={74} fill="#FFFFFF" opacity={0.32} />
      {waves.map((y, i) => (
        <Path key={y} d={`M0 ${y} q 50 ${-14 - i * 5} 100 0 t 100 0 t 100 0 t 100 0 L400 800 L0 800 Z`} fill={near} opacity={0.35 + i * 0.2} />
      ))}
    </>
  )
}
