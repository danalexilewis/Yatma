import { useState } from 'react'
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import type { Project } from '../schema.ts'
import { enterPresses } from './internal/keys.ts'
import { useColors, useStyles } from './internal/look.tsx'
import { space, type Colors } from '../theme.ts'
import { CloseIcon } from './internal/Icons.tsx'
import { Button, Field, IconButton, Note, Problem } from './internal/parts.tsx'

type Props = {
  bookmarks: Project['bookmarks']
  // Each returns why not when it's refused.
  onSave: (title: string, url: string) => string
  onRemove: (url: string) => string
}

// Links kept with a project. They open in the browser.
export function Bookmarks({ bookmarks, onSave, onRemove }: Props) {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [problem, setProblem] = useState('')

  function save() {
    const why = onSave(title, url)
    setProblem(why)
    if (why !== '') return
    setTitle('')
    setUrl('')
    setAdding(false)
  }

  function open(address: string) {
    setProblem('')
    Linking.openURL(address).catch(() => setProblem('That link didn’t open. Check its address.'))
  }

  return (
    <View style={styles.all}>
      {bookmarks.length === 0 && <Note>Keep useful links, documents and references with the project.</Note>}
      {bookmarks.map((bookmark) => (
        <View key={bookmark.url} style={styles.item}>
          <Pressable
            onPress={() => open(bookmark.url)}
            accessibilityRole="link"
            {...enterPresses(() => open(bookmark.url))}
            style={({ pressed }) => [styles.words, pressed && styles.pressed]}
          >
            <Text style={styles.title}>{bookmark.title}</Text>
            <Text style={styles.address} numberOfLines={1}>
              {bookmark.url}
            </Text>
          </Pressable>
          <IconButton label={'Remove ' + bookmark.title} onPress={() => setProblem(onRemove(bookmark.url))}>
            <CloseIcon size={18} color={colors.muted} />
          </IconButton>
        </View>
      ))}
      {!adding && <Problem message={problem} />}
      {!adding && (
        <View style={styles.row}>
          <Button label="Add a bookmark" onPress={() => setAdding(true)} />
        </View>
      )}
      {adding && (
        <View style={styles.form}>
          <Field label="Web address" placeholder="example.com" value={url} onChangeText={setUrl} maxLength={2048} autoCapitalize="none" autoCorrect={false} inputMode="url" onSubmitEditing={save} />
          <Field label="Name" hint="Leave it empty to use the site’s name." value={title} onChangeText={setTitle} maxLength={200} onSubmitEditing={save} />
          <Problem message={problem} />
          <View style={styles.row}>
            <Button label="Save bookmark" kind="main" onPress={save} />
            <Button label="Close" kind="quiet" onPress={() => setAdding(false)} />
          </View>
        </View>
      )}
    </View>
  )
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  all: { gap: space.sm },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 52, borderBottomWidth: 1, borderBottomColor: colors.line },
  words: { flex: 1, gap: 2, minHeight: 44, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.accent },
  address: { fontSize: 13, lineHeight: 18, color: colors.muted },
  form: { gap: space.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
})
