import { useState } from 'react'
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { findPlaces, type Place } from '../places.ts'
import type { Project, Task } from '../schema.ts'
import { radius, space, type Colors } from '../theme.ts'
import { CloseIcon } from './internal/Icons.tsx'
import { useColors, useStyles } from './internal/look.tsx'
import { useLessMotion } from './internal/motion.ts'
import { IconButton } from './internal/parts.tsx'

type Props = {
  open: boolean
  projects: Project[]
  tasks: { task: Task; project: Project | null }[]
  onGo: (place: Place) => void
  onClose: () => void
}

// Goes straight to a task, a project or a part of Yatma. Type some of its name.
export function Jump({ open, onClose, ...rest }: Props) {
  const less = useLessMotion()
  let animation: 'fade' | 'none' = 'fade'
  if (less) animation = 'none'
  return (
    <Modal visible={open} transparent animationType={animation} onRequestClose={onClose} statusBarTranslucent>
      <Sheet {...rest} onClose={onClose} />
    </Modal>
  )
}

const LIST = 'jump-list'
// React Native has no name for this role, and a browser does.
const listRole: object = { role: 'listbox' }

function Sheet({ projects, tasks, onGo, onClose }: Omit<Props, 'open'>) {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  const { top, bottom } = useSafeAreaInsets()
  const [query, setQuery] = useState('')
  const [place, setPlace] = useState(0)
  const found = findPlaces(query, projects, tasks)
  const chosen = found[place]

  function type(text: string) {
    setQuery(text)
    setPlace(0)
  }

  function step(by: number) {
    if (found.length === 0) return
    const next = (place + by + found.length) % found.length
    setPlace(next)
    if (Platform.OS === 'web') document.getElementById(found[next].id)?.scrollIntoView({ block: 'nearest' })
  }

  function onKey(key: string, prevent: () => void) {
    if (key !== 'ArrowDown' && key !== 'ArrowUp') return
    // Otherwise the cursor jumps to one end of what was typed.
    prevent()
    if (key === 'ArrowDown') step(1)
    else step(-1)
  }

  return (
    <View style={[styles.screen, { paddingTop: top + space.xl, paddingBottom: bottom + space.lg }]}>
      <Pressable onPress={onClose} tabIndex={-1} accessibilityLabel="Close" style={styles.veil} />
      <View style={styles.sheet} accessibilityLabel="Jump to">
        <View style={styles.top}>
          <TextInput
            autoFocus
            role="combobox"
            accessibilityLabel="Jump to"
            aria-expanded
            {...listNames(chosen)}
            placeholder="Where would you like to go?"
            placeholderTextColor={colors.muted}
            value={query}
            onChangeText={type}
            onKeyPress={(event) => onKey(event.nativeEvent.key, () => event.preventDefault())}
            onSubmitEditing={() => {
              if (chosen) onGo(chosen)
            }}
            submitBehavior="submit"
            returnKeyType="go"
            autoCorrect={false}
            maxLength={100}
            style={styles.input}
          />
          <IconButton label="Close" onPress={onClose}>
            <CloseIcon size={20} color={colors.muted} />
          </IconButton>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" style={styles.results}>
          <View id={LIST} {...listRole} accessibilityLabel="Places">
            {found.map((item, i) => (
              <Pressable
                key={item.id}
                id={item.id}
                role="option"
                tabIndex={-1}
                aria-selected={i === place}
                onPress={() => onGo(item)}
                onHoverIn={() => setPlace(i)}
                style={[styles.result, i === place && styles.chosen]}
              >
                <Text style={[styles.title, i === place && styles.chosenTitle]} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.about} numberOfLines={1}>
                  {item.about}
                </Text>
              </Pressable>
            ))}
          </View>
          {found.length === 0 && (
            <Text accessibilityLiveRegion="polite" style={styles.none}>
              Nothing here has those words.
            </Text>
          )}
        </ScrollView>
        {Platform.OS === 'web' && <Text style={styles.help}>↑ and ↓ to choose, Enter to go, Esc to close</Text>}
      </View>
    </View>
  )
}

// Tells a screen reader which result is chosen, while the cursor stays in the field.
function listNames(chosen?: Place): object {
  if (!chosen) return { 'aria-controls': LIST }
  return { 'aria-controls': LIST, 'aria-activedescendant': chosen.id }
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', paddingHorizontal: space.lg },
  veil: { ...StyleSheet.absoluteFill, backgroundColor: colors.veil },
  // One height, so nothing moves as the list gets shorter.
  sheet: {
    width: '100%',
    maxWidth: 560,
    height: 520,
    maxHeight: '100%',
    marginTop: '4%',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    boxShadow: colors.shadow,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderBottomWidth: 1, borderBottomColor: colors.line },
  input: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: space.md, borderRadius: radius.sm, fontSize: 17, color: colors.ink },
  results: { flex: 1, padding: space.sm },
  result: { minHeight: 52, justifyContent: 'center', gap: 1, paddingHorizontal: space.md, paddingVertical: 6, borderRadius: radius.sm },
  chosen: { backgroundColor: colors.accentSoft },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.ink },
  chosenTitle: { color: colors.accent },
  about: { fontSize: 13, lineHeight: 18, color: colors.muted },
  none: { padding: space.md, fontSize: 15, lineHeight: 21, color: colors.muted },
  help: { paddingHorizontal: space.lg, paddingVertical: space.md, borderTopWidth: 1, borderTopColor: colors.line, fontSize: 13, lineHeight: 18, color: colors.muted },
})
