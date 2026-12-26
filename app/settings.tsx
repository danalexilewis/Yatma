import { at, change, service, startAgain, useWorkspace } from '../client.ts'
import { SceneChooser } from '../components/SceneChooser.tsx'
import { Page } from '../components/internal/Page.tsx'
import { Chips, ConfirmButton, Section, Stepper } from '../components/internal/parts.tsx'
import { duration } from '../format.ts'
import type { Preferences } from '../schema.ts'

type Answer = 'on' | 'off'
const onOrOff: { value: Answer; label: string }[] = [
  { value: 'on', label: 'Yes' },
  { value: 'off', label: 'No' },
]

// How Yatma plans a day.
export function Settings() {
  useWorkspace()
  const { automaticBreaks, workMinutes, breakMinutes, defaultMinutes, scene } = service.readPreferences({})

  let breaks: Answer = 'off'
  if (automaticBreaks) breaks = 'on'

  function set(changes: Partial<Omit<Preferences, 'id'>>) {
    change(() => service.updatePreferences({ ...at(), ...changes }))
  }

  return (
    <Page>
      <Section title="Breaks" note="Yatma puts a break in your stack each time the work adds up.">
        <Chips label="Put breaks in for me" options={onOrOff} value={breaks} onChange={(value) => set({ automaticBreaks: value === 'on' })} />
        <Stepper label="After this much work" value={workMinutes} text={duration(workMinutes)} step={15} min={15} max={480} onChange={(minutes) => set({ workMinutes: minutes })} />
        <Stepper label="A break lasts" value={breakMinutes} text={duration(breakMinutes)} step={5} min={5} max={120} onChange={(minutes) => set({ breakMinutes: minutes })} />
      </Section>
      <Section title="Times">
        <Stepper label="A task with no estimate gets" value={defaultMinutes} text={duration(defaultMinutes)} step={5} min={5} max={480} onChange={(minutes) => set({ defaultMinutes: minutes })} />
      </Section>
      <Section title="Behind Focus">
        <SceneChooser value={scene} onChange={(next) => set({ scene: next })} />
      </Section>
      <Section title="Sample tasks" note="Your tasks are kept on this device only.">
        <ConfirmButton
          label="Start again with the samples"
          ask="This deletes every task, project and routine you’ve made. You can’t undo it."
          yes="Delete and start again"
          onConfirm={startAgain}
        />
      </Section>
    </Page>
  )
}

export default Settings
