import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import { allowReminders, at, beginSound, change, remindersWork, service, setLook, startAgain, useLook, useSoundState, useWorkspace } from '../client.ts'
import { LookChooser } from '../components/LookChooser.tsx'
import { SceneChooser } from '../components/SceneChooser.tsx'
import { SettingsMenu } from '../components/SettingsMenu.tsx'
import { SoundControls } from '../components/SoundControls.tsx'
import { Page } from '../components/internal/Page.tsx'
import { Button, Chips, ConfirmButton, Field, Note, Problem, Section, Stepper } from '../components/internal/parts.tsx'
import { clockTime, duration, momentOf, readTime } from '../format.ts'
import { sectionFor, type SettingsSection } from '../places.ts'
import type { Scene } from '../schema.ts'
import { space, TABLET } from '../theme.ts'

// How Yatma looks, sounds and plans a day. Each part has its own address, such as
// /settings?section=sound.
export function Settings() {
  const { width } = useWindowDimensions()
  const params = useLocalSearchParams<{ section?: string }>()
  const section = sectionFor(params.section)
  const wide = width >= TABLET

  function open(next: SettingsSection) {
    router.setParams({ section: next })
  }

  return (
    <View style={styles.screen}>
      {wide && (
        <View style={styles.side}>
          <SettingsMenu section={section} wide onChange={open} />
        </View>
      )}
      <View style={styles.page}>
        <Page key={section}>
          {!wide && <SettingsMenu section={section} wide={false} onChange={open} />}
          <Part section={section} />
        </Page>
      </View>
    </View>
  )
}

export default Settings

function Part({ section }: { section: SettingsSection }) {
  if (section === 'sound') return <Sound />
  if (section === 'reminders') return <Reminders />
  if (section === 'day') return <Day />
  if (section === 'device') return <Device />
  return <Appearance />
}

function Appearance() {
  const { mode, accent } = useLook()
  return (
    <Section title="Appearance" note="Kept on this device. It changes every screen at once.">
      <LookChooser look={{ mode, accent }} onChange={setLook} />
    </Section>
  )
}

function Sound() {
  useWorkspace()
  const state = useSoundState()
  const { scene, volume, muted } = service.readPreferences({})

  function choose(next: Scene) {
    change(() => service.updatePreferences({ ...at(), scene: next }))
    beginSound()
  }

  function set(changes: { volume?: number; muted?: boolean }) {
    change(() => service.setSound({ ...at(), ...changes }))
    beginSound()
  }

  return (
    <Section title="Focus and sound" note="Forest, rain and ocean each have a sound of their own.">
      <SceneChooser value={scene} onChange={choose} />
      <SoundControls scene={scene} volume={volume} muted={muted} state={state} onChange={set} onStart={beginSound} />
    </Section>
  )
}

type Answer = 'on' | 'off'
const onOrOff: { value: Answer; label: string }[] = [
  { value: 'on', label: 'Yes' },
  { value: 'off', label: 'No' },
]

type Plan = { automaticBreaks?: boolean; workMinutes?: number; breakMinutes?: number; defaultMinutes?: number }

function Day() {
  useWorkspace()
  const { automaticBreaks, workMinutes, breakMinutes, defaultMinutes } = service.readPreferences({})
  let breaks: Answer = 'off'
  if (automaticBreaks) breaks = 'on'

  function set(changes: Plan) {
    change(() => service.updatePreferences({ ...at(), ...changes }))
  }

  return (
    <>
      <Section title="Breaks" note="Yatma puts a break in your stack each time the work adds up.">
        <Chips label="Put breaks in for me" options={onOrOff} value={breaks} onChange={(value) => set({ automaticBreaks: value === 'on' })} />
        <Stepper label="After this much work" value={workMinutes} text={duration(workMinutes)} step={15} min={15} max={480} onChange={(minutes) => set({ workMinutes: minutes })} />
        <Stepper label="A break lasts" value={breakMinutes} text={duration(breakMinutes)} step={5} min={5} max={120} onChange={(minutes) => set({ breakMinutes: minutes })} />
      </Section>
      <Section title="Times">
        <Stepper label="A task with no estimate gets" value={defaultMinutes} text={duration(defaultMinutes)} step={5} min={5} max={480} onChange={(minutes) => set({ defaultMinutes: minutes })} />
      </Section>
    </>
  )
}

// When the review invitation starts out, if you turn it on.
const EVENING = 17 * 60

function Reminders() {
  useWorkspace()
  const { timeUpNotice, reviewAt } = service.readPreferences({})
  const [problem, setProblem] = useState('')
  const [text, setText] = useState('')
  let timeUp: Answer = 'off'
  if (timeUpNotice) timeUp = 'on'
  let review: Answer = 'off'
  if (reviewAt !== null) review = 'on'

  if (!remindersWork) {
    return (
      <Section title="Reminders">
        <Note>A browser can’t remind you later. Open Yatma on your phone to turn these on.</Note>
      </Section>
    )
  }

  // Saves the choice, then asks the phone if anything is to be shown.
  async function set(changes: { timeUpNotice?: boolean; reviewAt?: number | null }) {
    change(() => service.setNotices({ ...at(), ...changes }))
    setProblem('')
    if (changes.timeUpNotice === false || changes.reviewAt === null) return
    setProblem(await allowReminders())
  }

  function setTime() {
    const minutes = readTime(text)
    if (minutes === undefined) {
      setProblem('Write a time, such as 17:00 or 5pm.')
      return
    }
    setText('')
    set({ reviewAt: minutes })
  }

  return (
    <>
      <Section title="Time’s up" note="A notification when the time for the running item ends.">
        <Chips label="Tell me" options={onOrOff} value={timeUp} onChange={(value) => set({ timeUpNotice: value === 'on' })} />
      </Section>
      <Section title="Review the day" note="An invitation each day to fit what’s left to your time.">
        <Chips label="Invite me" options={onOrOff} value={review} onChange={(value) => set({ reviewAt: eveningIf(value) })} />
        {reviewAt !== null && (
          <>
            <Note>{'Each day at ' + clockTime(momentOf('2027-01-01', reviewAt)) + '.'}</Note>
            <Field label="Another time" placeholder="17:00" value={text} onChangeText={setText} maxLength={8} onSubmitEditing={setTime} />
            <Button label="Change the time" onPress={setTime} />
          </>
        )}
      </Section>
      <Problem message={problem} />
    </>
  )
}

function eveningIf(answer: Answer) {
  if (answer === 'on') return EVENING
  return null
}

function Device() {
  return (
    <Section title="Sample tasks" note="Your tasks are kept on this device only.">
      <ConfirmButton
        label="Start again with the samples"
        ask="This deletes every task, project and routine you’ve made. You can’t undo it."
        yes="Delete and start again"
        onConfirm={startAgain}
      />
    </Section>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, flexDirection: 'row' },
  side: { width: 208, padding: space.lg, paddingRight: 0 },
  page: { flex: 1, minWidth: 0 },
})
