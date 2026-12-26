import { useState } from 'react'
import { at, attempt, change, service, useWorkspace } from '../client.ts'
import { RoutineCard } from '../components/RoutineCard.tsx'
import { RoutineForm } from '../components/RoutineForm.tsx'
import { Page } from '../components/internal/Page.tsx'
import { Button, Note } from '../components/internal/parts.tsx'
import type { Routine, RoutineItem } from '../schema.ts'

const NEW = 'new'

// Things you often do together, ready to add to a day.
export function Routines() {
  useWorkspace()
  const [editing, setEditing] = useState('')
  const [added, setAdded] = useState('')
  const routines = service.listRoutines({})
  const { openingRoutineId } = service.readPreferences({})

  function save(title: string, items: RoutineItem[], routineId?: string) {
    const why = attempt(() => change(() => service.saveRoutine({ ...at(), routineId, title, items })))
    if (why === '') setEditing('')
    return why
  }

  function load(routine: Routine) {
    change(() => service.loadRoutine({ ...at(), routineId: routine.id }))
    setAdded(routine.title + ' is in today’s stack.')
  }

  // Choosing the one already used turns it off.
  function open(routine: Routine) {
    let next: string | null = routine.id
    if (openingRoutineId === routine.id) next = null
    change(() => service.updatePreferences({ ...at(), openingRoutineId: next }))
  }

  return (
    <Page>
      {routines.map((routine) => {
        if (routine.id === editing) {
          return (
            <RoutineForm
              key={routine.id}
              routine={routine}
              onSave={(title, items) => save(title, items, routine.id)}
              onCancel={() => setEditing('')}
            />
          )
        }
        return (
          <RoutineCard
            key={routine.id}
            routine={routine}
            opening={routine.id === openingRoutineId}
            onLoad={() => load(routine)}
            onEdit={() => setEditing(routine.id)}
            onOpening={() => open(routine)}
            onRemove={() => change(() => service.removeRoutine({ ...at(), routineId: routine.id }))}
          />
        )
      })}
      {routines.length === 0 && <Note>You have no routines yet. Morning setup and shutting down for the day are good ones to start with.</Note>}
      {editing === NEW && <RoutineForm onSave={save} onCancel={() => setEditing('')} />}
      {editing !== NEW && <Button label="New routine" onPress={() => setEditing(NEW)} />}
      {added !== '' && <Note>{added}</Note>}
    </Page>
  )
}

export default Routines
