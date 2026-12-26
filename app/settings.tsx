import { router, useLocalSearchParams } from 'expo-router'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import { at, beginSound, change, service, setLook, startAgain, useLook, useSoundState, useWorkspace } from '../client.ts'
import { LookChooser } from '../components/LookChooser.tsx'
import { SceneChooser } from '../components/SceneChooser.tsx'
import { SettingsMenu } from '../components/SettingsMenu.tsx'
import { SoundControls } from '../components/SoundControls.tsx'
import { Page } from '../components/internal/Page.tsx'
import { Chips, ConfirmButton, Section, Stepper } from '../components/internal/parts.tsx'
import { duration } from '../format.ts'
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
