import { createContext, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { Animated, PanResponder, Platform, Pressable, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native'
import { columnAt, placeAt, scrollStep, type Area, type Place } from '../../drop.ts'
import { useColors, useStyles } from './look.tsx'
import { radius, space, type Colors } from '../../theme.ts'
import { CloseIcon, GripIcon } from './Icons.tsx'
import { Page } from './Page.tsx'

// Dragging rows of a list, by a handle, within a list or to another. While a row is held, the
// places at the foot of the screen can take it too.

export type Drop = { id: string } & ({ target: string } | Place)
type Shown = ComponentRef<typeof View>
type Target = { id: string; label: string }
type Held = { id: string; label: string }
type Board = {
  held: Held | null
  place: Place | null
  keep: (list: string, id: string | null, view: Shown | null) => void
  start: (held: Held, x: number, y: number) => void
  move: (x: number, y: number) => void
  end: () => void
  cancel: () => void
}
const BoardContext = createContext<Board | null>(null)
const ListContext = createContext('')

const TARGETS = 76
const CARD = 52

type PageProps = {
  children: ReactNode
  targets: Target[]
  onDrop: (drop: Drop) => void
  // Stays at the foot of the screen while the rest scrolls.
  footer?: ReactNode
}

// A Page whose rows can be dragged.
export function DragPage({ children, targets, onDrop, footer }: PageProps) {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  const [held, setHeld] = useState<Held | null>(null)
  const [place, setPlace] = useState<Place | null>(null)
  const [target, setTarget] = useState('')
  const frame = useRef<Shown>(null)
  const scroller = useRef<ScrollViewInstance>(null)
  const views = useRef(new Map<string, { list: string; id: string | null; view: Shown }>())
  const card = useRef(new Animated.Value(0)).current
  // What the hand is doing now. Kept apart from state, because it changes many times a second.
  const hand = useRef({
    held: null as Held | null,
    x: 0,
    y: 0,
    scroll: 0,
    longest: 0,
    frame: { left: 0, top: 0, width: 1, height: 1 },
    areas: [] as Area[],
    place: null as Place | null,
    target: '',
  }).current
  const timer = useRef<ReturnType<typeof setInterval>>(undefined)

  function keep(list: string, id: string | null, view: Shown | null) {
    const key = list + ' ' + (id ?? '')
    if (view) views.current.set(key, { list, id, view })
    else views.current.delete(key)
  }

  // Finds where every list and row is, counted from the top of the page.
  function measure() {
    frame.current?.measureInWindow((left, top, width, height) => {
      hand.frame = { left, top, width, height }
      move(hand.x, hand.y)
    })
    const areas: Area[] = []
    hand.areas = areas
    const areaOf = (list: string) => {
      const found = areas.find((area) => area.id === list)
      if (found) return found
      const area = { id: list, top: 0, bottom: 0, rows: [] }
      areas.push(area)
      return area
    }
    for (const { list, id, view } of views.current.values()) {
      view.measureInWindow((_, y, __, height) => {
        const top = y + hand.scroll
        const area = areaOf(list)
        if (id) area.rows.push({ id, top, bottom: top + height })
        else Object.assign(area, { top, bottom: top + height })
      })
    }
  }

  function look() {
    if (!hand.held) return
    const { left, top, width, height } = hand.frame
    let over = ''
    let next: Place | null = null
    if (hand.y > top + height - TARGETS) over = targets[columnAt(hand.x, left, width, targets.length)]?.id ?? ''
    else next = placeAt(hand.areas, hand.y + hand.scroll, hand.held.id)
    if (over !== hand.target) setTarget(over)
    if (next?.list !== hand.place?.list || next?.before !== hand.place?.before) setPlace(next)
    hand.target = over
    hand.place = next
  }

  // Scrolls while something is held near the top or bottom.
  function scroll() {
    const { top, height } = hand.frame
    if (hand.y > top + height - TARGETS) return
    const step = scrollStep(hand.y, top, top + height - TARGETS)
    const to = Math.max(0, Math.min(hand.longest - height, hand.scroll + step))
    if (step === 0 || to === hand.scroll) return
    hand.scroll = to
    scroller.current?.scrollTo({ y: to, animated: false })
    look()
  }

  function start(next: Held, x: number, y: number) {
    hand.held = next
    hand.x = x
    hand.y = y
    measure()
    setHeld(next)
    clearInterval(timer.current)
    timer.current = setInterval(scroll, 16)
  }

  function move(x: number, y: number) {
    if (!hand.held) return
    hand.x = x
    hand.y = y
    // Above the finger, so that it hides neither where it would land nor the places below.
    const { top, height } = hand.frame
    card.setValue(Math.max(0, Math.min(height - TARGETS - CARD - 8, y - top - CARD - 14)))
    look()
  }

  function cancel() {
    clearInterval(timer.current)
    hand.held = null
    hand.place = null
    hand.target = ''
    setHeld(null)
    setPlace(null)
    setTarget('')
  }

  function end() {
    const { held: item, place: to, target: over } = hand
    cancel()
    if (!item) return
    if (over !== '') onDrop({ id: item.id, target: over })
    else if (to) onDrop({ id: item.id, ...to })
  }

  useEffect(() => () => clearInterval(timer.current), [])
  useEffect(() => {
    if (!held || Platform.OS !== 'web') return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') cancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [held])

  return (
    <BoardContext.Provider value={{ held, place, keep, start, move, end, cancel }}>
      <View ref={frame} style={styles.frame} collapsable={false}>
        <Page
          scroller={scroller}
          still={held !== null}
          footer={footer}
          onScroll={(y) => {
            hand.scroll = y
          }}
          onLength={(height) => {
            hand.longest = height
          }}
        >
          {children}
        </Page>
        {held && (
          <View pointerEvents="none" style={styles.targets}>
            {targets.map(({ id, label }) => (
              <View key={id} style={[styles.target, id === target && styles.over]}>
                <Text style={[styles.targetLabel, id === target && styles.overLabel]}>{label}</Text>
              </View>
            ))}
          </View>
        )}
        {held && (
          <Animated.View pointerEvents="none" style={[styles.card, { transform: [{ translateY: card }] }]}>
            <Text style={styles.cardLabel} numberOfLines={1}>
              {held.label}
            </Text>
            <GripIcon color={colors.accent} />
          </Animated.View>
        )}
      </View>
    </BoardContext.Provider>
  )
}

// A list that rows can be dropped in, even when it is empty.
export function DragList({ id, children }: { id: string; children: ReactNode }) {
  const styles = useStyles(makeStyles)
  const board = useContext(BoardContext)
  const isHere = board?.place?.list === id && board.place.before === null
  return (
    <ListContext.Provider value={id}>
      <View ref={(view) => board?.keep(id, null, view)} collapsable={false} style={styles.list}>
        {children}
        {isHere && <View style={[styles.line, styles.after]} />}
      </View>
    </ListContext.Provider>
  )
}

export function DragRow({ id, children }: { id: string; children: ReactNode }) {
  const styles = useStyles(makeStyles)
  const board = useContext(BoardContext)
  const list = useContext(ListContext)
  const isHere = board?.place?.list === list && board.place.before === id
  return (
    <View
      ref={(view) => board?.keep(list, id, view)}
      collapsable={false}
      style={board?.held?.id === id && styles.lifted}
    >
      {children}
      {isHere && <View style={[styles.line, styles.before]} />}
    </View>
  )
}

type HandleProps = {
  id: string
  // The name of what it moves.
  title: string
  open: boolean
  // Opens or closes the row's options, which can do everything a drag can.
  onToggle: () => void
  onStep?: (to: 'up' | 'down') => void
}

// Drag it to move its row, or press it for options. Up and down arrows move the row too.
export function DragHandle({ id, title, open, onToggle, onStep }: HandleProps) {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  const board = useContext(BoardContext)
  const wasDragged = useRef(false)
  const latest = useRef({ board, title, onToggle })
  latest.current = { board, title, onToggle }
  const pan = useRef(
    PanResponder.create({
      // Taken from the first touch, so the page doesn't scroll away under it.
      onStartShouldSetPanResponderCapture: () => latest.current.board !== null,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        wasDragged.current = false
      },
      onPanResponderMove: (_, { dx, dy, moveX, moveY }) => {
        const { board, title } = latest.current
        if (wasDragged.current) board?.move(moveX, moveY)
        else if (Math.abs(dx) + Math.abs(dy) > 6) {
          wasDragged.current = true
          board?.start({ id, label: title }, moveX, moveY)
        }
      },
      onPanResponderRelease: () => {
        const { board, onToggle } = latest.current
        if (wasDragged.current) board?.end()
        // A browser sends its own click. On a phone, this touch is the press.
        else if (Platform.OS !== 'web') onToggle()
      },
      onPanResponderTerminate: () => latest.current.board?.cancel(),
    }),
  ).current

  function press() {
    // A browser also clicks at the end of a drag.
    if (!wasDragged.current) onToggle()
    wasDragged.current = false
  }

  let label = 'Options for ' + title
  if (open) label = 'Close options for ' + title
  return (
    <View {...pan.panHandlers} style={grabbable}>
      <Pressable
        onPress={press}
        accessibilityRole="button"
        accessibilityLabel={label}
        aria-expanded={open}
        accessibilityActions={[
          { name: 'up', label: 'Move up' },
          { name: 'down', label: 'Move down' },
        ]}
        onAccessibilityAction={({ nativeEvent }) => onStep?.(nativeEvent.actionName as 'up' | 'down')}
        style={({ pressed }) => [styles.handle, pressed && styles.pressed]}
        {...keys(onStep)}
      >
        {open && <CloseIcon size={20} color={colors.muted} />}
        {!open && <GripIcon />}
      </Pressable>
    </View>
  )
}

function keys(onStep: HandleProps['onStep']): object {
  if (Platform.OS !== 'web' || !onStep) return {}
  return {
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
      event.preventDefault()
      // The row moves on the page, which can take the focus away. Give it back.
      const handle = event.currentTarget as HTMLElement
      if (event.key === 'ArrowUp') onStep('up')
      else onStep('down')
      requestAnimationFrame(() => handle.focus())
    },
  }
}

const grabbable = Platform.select({ web: { touchAction: 'none', userSelect: 'none', cursor: 'grab' } as object })

const makeStyles = (colors: Colors) => StyleSheet.create({
  frame: { flex: 1 },
  list: { gap: space.sm, minHeight: 44 },
  lifted: { opacity: 0.35 },
  line: { position: 'absolute', left: 0, right: 0, height: 4, borderRadius: 2, backgroundColor: colors.accent, pointerEvents: 'none' },
  // In the middle of the gap between two rows.
  before: { top: -6 },
  after: { bottom: -6 },
  handle: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  pressed: { opacity: 0.6 },
  card: {
    position: 'absolute',
    top: 0,
    left: space.xl,
    right: space.xl,
    maxWidth: 420,
    height: CARD,
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 'auto',
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.accent,
    backgroundColor: colors.surface,
    boxShadow: colors.shadow,
  },
  cardLabel: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.ink },
  targets: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: TARGETS,
    flexDirection: 'row',
    gap: space.sm,
    padding: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.canvas,
  },
  target: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.border,
  },
  over: { borderStyle: 'solid', borderColor: colors.accent, backgroundColor: colors.accent },
  targetLabel: { fontSize: 14, fontWeight: '700', textAlign: 'center', color: colors.ink },
  overLabel: { color: colors.onAccent },
})
