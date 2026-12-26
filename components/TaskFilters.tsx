import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import type { Requests } from '../contracts.ts'
import type { Project } from '../schema.ts'
import { useStyles } from './internal/look.tsx'
import { radius, space, type Colors } from '../theme.ts'
import { FilterIcon } from './internal/Icons.tsx'
import { Button, Chips } from './internal/parts.tsx'

type Ask = Required<Requests['listTasks']>
export type Filters = {
  scheduled: Ask['scheduled'] | 'any'
  due: Ask['due'] | 'any'
  sort: Ask['sort']
  // The id of a project, or 'any' or 'none'.
  project: string
}

export const noFilters: Filters = { scheduled: 'any', due: 'any', sort: 'yours', project: 'any' }

const days: { value: Filters['scheduled']; label: string }[] = [
  { value: 'any', label: 'Any day' },
  { value: 'today', label: 'Today' },
  { value: 'thisWeek', label: 'This week' },
  { value: 'nextWeek', label: 'Next week' },
  { value: 'later', label: 'Later, or no day' },
]
const dues: { value: Filters['due']; label: string }[] = [
  { value: 'any', label: 'Any date' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'today', label: 'Today' },
  { value: 'upcoming', label: 'Next 7 days' },
  { value: 'undated', label: 'No due date' },
]
const sorts: { value: Filters['sort']; label: string }[] = [
  { value: 'yours', label: 'Your order' },
  { value: 'priority', label: 'Priority' },
  { value: 'due', label: 'Due date' },
  { value: 'scheduled', label: 'Day' },
  { value: 'title', label: 'Title' },
  { value: 'updated', label: 'Last changed' },
]

type Props = {
  filters: Filters
  projects: Project[]
  onChange: (filters: Filters) => void
  // Starts choosing several tasks, or stops.
  selecting: boolean
  onSelecting: () => void
}

// Narrows the task list and puts it in order. The choices stay folded away until asked for.
export function TaskFilters({ filters, projects, onChange, selecting, onSelecting }: Props) {
  const styles = useStyles(makeStyles)
  const [open, setOpen] = useState(false)
  const inUse = [filters.scheduled, filters.due, filters.project].filter((value) => value !== 'any').length
  const isUsual = inUse === 0 && filters.sort === 'yours'
  const projectChoices = projects.map((project) => ({ value: project.id, label: project.title }))
  let label = 'Filter and sort'
  if (inUse > 0) label += ' · ' + inUse
  let select = 'Select'
  if (selecting) select = 'Stop selecting'
  return (
    <View style={styles.filters}>
      <View style={styles.row}>
        <Button label={label} icon={<FilterIcon size={20} />} expanded={open} onPress={() => setOpen(!open)} />
        <Button label={select} onPress={onSelecting} />
        {!isUsual && <Button label="Clear" kind="quiet" onPress={() => onChange(noFilters)} />}
      </View>
      {open && (
        <View style={styles.panel}>
          <Chips label="Planned for" options={days} value={filters.scheduled} onChange={(scheduled) => onChange({ ...filters, scheduled })} />
          <Chips label="Due" options={dues} value={filters.due} onChange={(due) => onChange({ ...filters, due })} />
          <Chips
            label="Project"
            options={[{ value: 'any', label: 'Any project' }, { value: 'none', label: 'No project' }, ...projectChoices]}
            value={filters.project}
            onChange={(project) => onChange({ ...filters, project })}
          />
          <Chips label="Order by" options={sorts} value={filters.sort} onChange={(sort) => onChange({ ...filters, sort })} />
        </View>
      )}
    </View>
  )
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  filters: { gap: space.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  panel: { gap: space.lg, padding: space.lg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
})
