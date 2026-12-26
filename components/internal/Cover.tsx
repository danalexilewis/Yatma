import { useEffect, useState } from 'react'
import { Image, StyleSheet, Text, View } from 'react-native'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { findPagePicture } from '../../client.ts'
import { initials, linkIn, numberFrom, picturesFor } from '../../cover.ts'
import type { Project, Task } from '../../schema.ts'
import { coverColors, radius } from '../../theme.ts'

type Props = {
  task?: Task | null
  project: Project | null
  // Its width and height. Without one, it is as wide as there is room for.
  size?: number
}

// The picture of a task or project: one somebody chose, one from a page it links to, or a small
// landscape in its project's colour. The title is always beside it, so it isn't read aloud.
export function Cover({ task = null, project, size }: Props) {
  const [failed, setFailed] = useState<string[]>([])
  const pagePicture = usePagePicture(task)
  const picture = picturesFor(task, project, pagePicture).find((address) => !failed.includes(address))
  let shape: object = styles.wide
  if (size) shape = { width: size, height: size }
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[styles.cover, shape]}>
      <Drawing seed={task?.id ?? project?.id ?? ''} title={project?.title ?? task?.title ?? ''} color={project?.color} size={size} />
      {picture && (
        <Image
          key={picture}
          source={{ uri: picture }}
          resizeMode="cover"
          onError={() => setFailed([...failed, picture])}
          style={StyleSheet.absoluteFill}
        />
      )}
    </View>
  )
}

function usePagePicture(task: Task | null) {
  const [picture, setPicture] = useState<string | null>(null)
  let link: string | undefined
  if (task && !task.picture) link = linkIn(task)
  useEffect(() => {
    let current = true
    setPicture(null)
    if (link) {
      findPagePicture(link).then((found) => {
        if (current) setPicture(found)
      })
    }
    return () => {
      current = false
    }
  }, [link])
  return picture
}

type DrawingProps = { seed: string; title: string; color?: string; size?: number }

// A sun over two hills. The seed moves them about, so each cover is a little different.
function Drawing({ seed, title, color, size = 0 }: DrawingProps) {
  const number = numberFrom(seed)
  const sun = 9 + (number % 23)
  const hill = 20 + (number % 7)
  const sky = color ?? coverColors[number % coverColors.length]
  return (
    <>
      <Svg width="100%" height="100%" viewBox="0 0 40 40" preserveAspectRatio="xMidYMid slice" style={StyleSheet.absoluteFill}>
        <Rect width={40} height={40} fill={sky} />
        <Circle cx={sun} cy={13} r={6} fill="#FFFFFF" opacity={0.22} />
        <Path d={`M0 ${hill + 4} Q10 ${hill - 5} 22 ${hill + 6} T40 ${hill} L40 40 L0 40 Z`} fill="#000000" opacity={0.16} />
        <Path d={`M0 ${hill + 12} Q14 ${hill + 3} 26 ${hill + 10} T40 ${hill + 8} L40 40 L0 40 Z`} fill="#000000" opacity={0.2} />
      </Svg>
      {size > 0 && <Text style={[styles.letters, { fontSize: Math.round(size * 0.38) }]}>{initials(title)}</Text>}
    </>
  )
}

const styles = StyleSheet.create({
  cover: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, overflow: 'hidden' },
  wide: { width: '100%', height: 120, borderRadius: radius.md },
  letters: { fontWeight: '700', color: '#FFFFFF' },
})
