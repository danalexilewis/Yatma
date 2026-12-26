import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Animated, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { useStyles } from './look.tsx'
import { radius, type Colors } from '../../theme.ts'
import { slide, useLessMotion } from './motion.ts'

export type SwipeAction = { label: string; danger?: boolean; onPress: () => void }

type Props = {
  children: ReactNode
  // What a swipe to the right shows, and a swipe to the left.
  right?: SwipeAction[]
  left?: SwipeAction[]
  // Whether this row's buttons are showing. A list keeps only one row open.
  open: boolean
  onOpen: (open: boolean) => void
}

const BUTTON = 84
type Side = 'right' | 'left'

// A row whose quick buttons show when you swipe it. A swipe only shows them: nothing happens
// until one is chosen. Every one of them is also in the row's options.
export function SwipeRow({ children, right = [], left = [], open, onOpen }: Props) {
  const styles = useStyles(makeStyles)
  const less = useLessMotion()
  const [side, setSide] = useState<Side | null>(null)
  const x = useRef(new Animated.Value(0)).current
  const start = useRef(0)

  function widthOf(which: Side) {
    if (which === 'right') return right.length * BUTTON
    return -left.length * BUTTON
  }

  function close() {
    slide(x, 0, less, () => setSide(null))
  }

  useEffect(() => {
    if (!open) close()
  }, [open])

  function place(dx: number) {
    const to = Math.max(widthOf('left'), Math.min(widthOf('right'), start.current + dx))
    x.setValue(to)
    if (to > 0) setSide('right')
    if (to < 0) setSide('left')
    return to
  }

  function letGo(dx: number) {
    const to = place(dx)
    let end = 0
    // Pulling a closed row 40 pixels opens it. An open one closes just as easily.
    if (start.current === 0 && to > 40) end = widthOf('right')
    if (start.current === 0 && to < -40) end = widthOf('left')
    if (start.current !== 0 && Math.abs(to) > Math.abs(start.current) - 40 && to * start.current > 0) end = start.current
    start.current = end
    if (end === 0) {
      close()
      onOpen(false)
    } else {
      slide(x, end, less)
      onOpen(true)
    }
  }

  // The gesture is made once, and always calls the newest of these.
  const latest = useRef({ place, letGo, open, side })
  latest.current = { place, letGo, open, side }
  const pan = useRef(
    PanResponder.create({
      // Mostly sideways is a swipe. Anything else is left to scroll the page.
      onMoveShouldSetPanResponderCapture: (_, { dx, dy }) => Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.5,
      onPanResponderGrant: () => {
        if (!latest.current.open) start.current = 0
      },
      onPanResponderMove: (_, { dx }) => {
        latest.current.place(dx)
      },
      onPanResponderRelease: (_, { dx }) => latest.current.letGo(dx),
      onPanResponderTerminate: () => latest.current.letGo(0),
    }),
  ).current

  let actions: SwipeAction[] = []
  if (side === 'right') actions = right
  if (side === 'left') actions = left
  if (right.length + left.length === 0) return <View>{children}</View>

  function choose(action: SwipeAction) {
    onOpen(false)
    action.onPress()
  }

  return (
    <View style={styles.row}>
      {side && (
        <View style={[styles.actions, side === 'left' && styles.atEnd]}>
          {actions.map((action) => (
            <Pressable
              key={action.label}
              onPress={() => choose(action)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.action, action.danger && styles.danger, pressed && styles.pressed]}
            >
              <Text style={[styles.label, action.danger && styles.dangerLabel]}>{action.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <Animated.View {...pan.panHandlers} style={[swipeable, { transform: [{ translateX: x }] }]}>
        {children}
        {side && (
          // Covers the row, so that swiping or closing it doesn't also press what is under it.
          <Pressable onPress={() => onOpen(false)} accessibilityLabel="Hide these buttons" style={StyleSheet.absoluteFill} />
        )}
      </Animated.View>
    </View>
  )
}

// A browser then scrolls up and down by itself, and leaves sideways to us.
const swipeable = Platform.select({ web: { touchAction: 'pan-y', userSelect: 'none' } as object })

const makeStyles = (colors: Colors) => StyleSheet.create({
  row: { borderRadius: radius.md, overflow: 'hidden' },
  actions: { ...StyleSheet.absoluteFill, flexDirection: 'row', backgroundColor: colors.wash, borderRadius: radius.md },
  atEnd: { justifyContent: 'flex-end' },
  action: { width: BUTTON, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, backgroundColor: colors.accentSoft },
  danger: { backgroundColor: colors.dangerSoft },
  pressed: { opacity: 0.6 },
  label: { fontSize: 14, lineHeight: 18, fontWeight: '700', textAlign: 'center', color: colors.accent },
  dangerLabel: { color: colors.danger },
})
