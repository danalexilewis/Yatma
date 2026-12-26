import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { at, attempt, change, service, useWorkspace } from '../client.ts'
import { ChangeList } from '../components/ChangeList.tsx'
import { Page } from '../components/internal/Page.tsx'
import { Button, Field, Note, Problem } from '../components/internal/parts.tsx'
import { plural } from '../format.ts'
import { space } from '../theme.ts'

// What was done today. Choose one or several, say why, and undo them together.
export function Changes() {
  useWorkspace()
  const [picked, setPicked] = useState<string[]>([])
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState('')
  const [result, setResult] = useState('')
  const changes = service.listChanges({})
  // One may have been undone, or dropped off the end, since it was chosen.
  const chosen = picked.filter((id) => changes.some((item) => item.id === id && !item.undone))

  function choose(changeId: string) {
    setProblem('')
    setResult('')
    if (chosen.includes(changeId)) setPicked(chosen.filter((id) => id !== changeId))
    else setPicked([...chosen, changeId])
  }

  function undo() {
    if (reason.trim() === '') {
      setProblem('Say why first. A few words are enough.')
      return
    }
    let outcome = ''
    const why = attempt(() => {
      const { undone, kept } = change(() => service.undoChanges({ ...at(), changeIds: chosen, reason }))
      outcome = describe(undone.length, chosen.length, kept)
    })
    setProblem(why)
    if (why !== '') return
    setPicked([])
    setReason('')
    setResult(outcome)
  }

  return (
    <Page
      footer={
        <View style={styles.form}>
          <Field
            label="Why undo?"
            placeholder="Such as: this wasn’t what I meant"
            value={reason}
            onChangeText={(text) => {
              setReason(text)
              setProblem('')
            }}
            maxLength={300}
            onSubmitEditing={undo}
          />
          <Problem message={problem} />
          <Button label={undoLabel(chosen.length)} kind="main" disabled={chosen.length === 0} onPress={undo} />
        </View>
      }
    >
      <Note>
        Choose what to undo. Anything you changed later stays as it is, and so does time you spent. A new day starts a new list.
      </Note>
      {result !== '' && (
        <View accessibilityLiveRegion="polite">
          <Note>{result}</Note>
        </View>
      )}
      <ChangeList changes={changes} chosen={chosen} onChoose={choose} />
    </Page>
  )
}

export default Changes

function undoLabel(count: number) {
  if (count === 0) return 'Undo'
  return 'Undo ' + plural(count, 'change', 'changes')
}

function describe(undone: number, asked: number, kept: string[]) {
  let text = 'Undone.'
  if (undone < asked) text = 'Undone ' + undone + ' of ' + asked + '.'
  if (kept.length === 0) return text
  return text + ' These changed later, so that part was kept: ' + kept.join(', ') + '.'
}

const styles = StyleSheet.create({ form: { gap: space.sm } })
