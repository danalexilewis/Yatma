import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { plural } from '../format.ts'
import type { Priority, Project } from '../schema.ts'
import { useStyles } from './internal/look.tsx'
import { priorities, space, type Colors } from '../theme.ts'
import { DayPicker } from './internal/DayPicker.tsx'
import { Button, Chips, Problem } from './internal/parts.tsx'

export type BulkChange = { projectId?: string | null; priority?: Priority | null; day?: string | null }
type Panel = '' | 'project' | 'day' | 'priority'

type Props = {
  count: number
  all: boolean
  projects: Project[]
  today: string
  // The deleted tasks are showing, so the one thing to do is bring them back.
  deleted: boolean
  problem: string
  onAll: () => void
  onNone: () => void
  onChange: (change: BulkChange) => void
  onDelete: () => void
  onRestore: () => void
}

const NONE = 'none'

// What to do with the tasks somebody has chosen.
export function BulkBar({ count, all, projects, today, deleted, problem, onAll, onNone, onChange, onDelete, onRestore }: Props) {
  const styles = useStyles(makeStyles)
  const [panel, setPanel] = useState<Panel>('')
  const nothing = count === 0

  function toggle(next: Panel) {
    if (panel === next) setPanel('')
    else setPanel(next)
  }

  function choose(change: BulkChange) {
    setPanel('')
    onChange(change)
  }

  function chooseProject(value: string) {
    if (value === NONE) choose({ projectId: null })
    else choose({ projectId: value })
  }

  function choosePriority(value: string) {
    if (value === NONE) choose({ priority: null })
    else choose({ priority: value as Priority })
  }

  const projectChoices = projects.map((project) => ({ value: project.id, label: project.title }))
  return (
    <View style={styles.bar}>
      <View style={styles.row}>
        <Text accessibilityLiveRegion="polite" style={styles.count}>
          {plural(count, 'task chosen', 'tasks chosen')}
        </Text>
        <Button label="All" kind="quiet" disabled={all} onPress={onAll} />
        <Button label="None" kind="quiet" disabled={nothing} onPress={onNone} />
      </View>
      <Problem message={problem} />
      {!deleted && !nothing && panel === 'project' && (
        <Chips label="Move them to" options={[{ value: NONE, label: 'No project' }, ...projectChoices]} value="" onChange={chooseProject} />
      )}
      {!deleted && !nothing && panel === 'day' && (
        <DayPicker label="Do them" none="No day" today={today} value={undefined} onChange={(day) => choose({ day })} />
      )}
      {!deleted && !nothing && panel === 'priority' && (
        <Chips label="Priority" options={[{ value: NONE, label: 'None' }, ...priorities]} value="" onChange={choosePriority} />
      )}
      {!deleted && (
        <View style={styles.row}>
          <Button label="Project" disabled={nothing} expanded={panel === 'project'} onPress={() => toggle('project')} />
          <Button label="Day" disabled={nothing} expanded={panel === 'day'} onPress={() => toggle('day')} />
          <Button label="Priority" disabled={nothing} expanded={panel === 'priority'} onPress={() => toggle('priority')} />
          <Button label="Delete" kind="danger" disabled={nothing} onPress={onDelete} />
        </View>
      )}
      {deleted && <Button label="Bring back" kind="main" disabled={nothing} onPress={onRestore} />}
    </View>
  )
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  bar: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  count: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.ink },
})
