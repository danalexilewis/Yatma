import { router, Stack, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { at, attempt, change, service, today, useWorkspace } from '../../client.ts'
import { DayPicker } from '../../components/internal/DayPicker.tsx'
import { CheckIcon } from '../../components/internal/Icons.tsx'
import { Page } from '../../components/internal/Page.tsx'
import { Gone } from '../../components/internal/Gone.tsx'
import { Button, Field, Problem } from '../../components/internal/parts.tsx'
import { readAddress } from '../../domains/projects.domain.ts'
import type { Project } from '../../schema.ts'
import { useColors, useStyles } from '../../components/internal/look.tsx'
import { legible, projectColors, space, type Colors } from '../../theme.ts'
import { spacePresses } from '../../components/internal/keys.ts'

// Starts a project. With ?id= in the address, it edits one.
export function ProjectForm() {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  useWorkspace()
  const { id } = useLocalSearchParams<{ id?: string }>()
  const before = find(id)
  const [title, setTitle] = useState(before?.title ?? '')
  const [description, setDescription] = useState(before?.description ?? '')
  const [color, setColor] = useState(before?.color ?? projectColors[0])
  const [targetDate, setTargetDate] = useState(before?.targetDate ?? null)
  const [picture, setPicture] = useState(before?.picture ?? '')
  const [problem, setProblem] = useState('')

  function save() {
    if (title.trim() === '') {
      setProblem('Give the project a name.')
      return
    }
    const address = readAddress(picture)
    if (picture.trim() !== '' && !address?.startsWith('https:')) {
      setProblem('Type the address of a picture, such as https://example.com/shed.jpg.')
      return
    }
    const fields = { ...at(), title, description, color, targetDate, picture: address ?? null }
    let projectId = id ?? ''
    const why = attempt(() => {
      change(() => {
        if (before) service.updateProject({ ...fields, projectId: before.id, archived: before.archived })
        else projectId = service.addProject(fields).id
      })
    })
    setProblem(why)
    if (why !== '') return
    // After a reload there is nothing to go back to.
    if (before && router.canGoBack()) router.back()
    else router.replace(`/projects/${projectId}`)
  }

  if (id && !before) return <Gone what="project" />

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
              aria-checked={choice === color}
              {...spacePresses(() => setColor(choice))}
              style={[styles.color, { backgroundColor: choice, borderColor: legible(choice, colors) }]}
            >
              {choice === color && <CheckIcon color="#FFFFFF" />}
            </Pressable>
          ))}
        </View>
      </View>
      <DayPicker label="Finish by" none="No date" today={today()} value={targetDate} onChange={setTargetDate} />
      <Field
        label="Picture"
        hint="The web address of a picture, starting with https. Its tasks show it too, unless they have their own."
        value={picture}
        onChangeText={setPicture}
        maxLength={2048}
        autoCapitalize="none"
        autoCorrect={false}
        inputMode="url"
      />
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

const makeStyles = (colors: Colors) => StyleSheet.create({
  colors: { gap: space.sm },
  label: { fontSize: 15, fontWeight: '600', color: colors.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  // The edge shows a dark colour on a dark screen.
  color: { borderWidth: 2, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
})
