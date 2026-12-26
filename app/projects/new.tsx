import { router, Stack, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { at, attempt, change, service, today, useWorkspace } from '../../client.ts'
import { DayPicker } from '../../components/internal/DayPicker.tsx'
import { CheckIcon } from '../../components/internal/Icons.tsx'
import { Page } from '../../components/internal/Page.tsx'
import { Button, Field, Problem } from '../../components/internal/parts.tsx'
import type { Project } from '../../schema.ts'
import { colors, projectColors, space } from '../../theme.ts'

// Starts a project. With ?id= in the address, it edits one.
export function ProjectForm() {
  useWorkspace()
  const { id } = useLocalSearchParams<{ id?: string }>()
  const before = find(id)
  const [title, setTitle] = useState(before?.title ?? '')
  const [description, setDescription] = useState(before?.description ?? '')
  const [color, setColor] = useState(before?.color ?? projectColors[0])
  const [targetDate, setTargetDate] = useState(before?.targetDate ?? null)
  const [problem, setProblem] = useState('')

  function save() {
    if (title.trim() === '') {
      setProblem('Give the project a name.')
      return
    }
    const fields = { ...at(), title, description, color, targetDate }
    let projectId = id ?? ''
    const why = attempt(() => {
      change(() => {
        if (before) service.updateProject({ ...fields, projectId: before.id, archived: before.archived })
        else projectId = service.addProject(fields).id
      })
    })
    setProblem(why)
    if (why !== '') return
    if (before) router.back()
    else router.replace(`/projects/${projectId}`)
  }

  let heading = 'New project'
  if (before) heading = 'Edit project'
  let action = 'Start project'
  if (before) action = 'Save project'
  return (
    <Page>
      <Stack.Screen options={{ title: heading }} />
      <Field label="Name" value={title} onChangeText={setTitle} maxLength={80} />
      <Field label="What it’s for" value={description} onChangeText={setDescription} maxLength={2000} multiline />
      <View style={styles.colors}>
        <Text style={styles.label}>Colour</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Colour" style={styles.row}>
          {projectColors.map((choice, i) => (
            <Pressable
              key={choice}
              onPress={() => setColor(choice)}
              accessibilityRole="radio"
              accessibilityLabel={'Colour ' + (i + 1)}
              accessibilityState={{ checked: choice === color }}
              style={[styles.color, { backgroundColor: choice }]}
            >
              {choice === color && <CheckIcon color="#FFFFFF" />}
            </Pressable>
          ))}
        </View>
      </View>
      <DayPicker label="Finish by" none="No date" today={today()} value={targetDate} onChange={setTargetDate} />
      <Problem message={problem} />
      <Button label={action} kind="main" onPress={save} />
    </Page>
  )
}

export default ProjectForm

function find(projectId?: string): Project | undefined {
  if (!projectId) return
  try {
    return service.viewProject({ today: today(), projectId }).project
  } catch {
    return undefined
  }
}

const styles = StyleSheet.create({
  colors: { gap: space.sm },
  label: { fontSize: 15, fontWeight: '600', color: colors.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  color: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
})
