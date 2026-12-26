import { useState } from 'react'
import { ChangeList } from '../components/ChangeList.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews three changes, one of them undone.
export function Preview() {
  const [chosen, setChosen] = useState(['b'])
  const now = Date.now()
  const changes = [
    { id: 'c', label: 'Edit task', about: 'Choose a heater', at: now, undone: null },
    { id: 'b', label: 'Add to today', about: 'Choose a heater', at: now - 60000, undone: null },
    { id: 'a', label: 'Cancel task', about: 'Book the dentist', at: now - 120000, undone: { at: now, reason: 'Wrong task' } },
  ]

  function choose(id: string) {
    if (chosen.includes(id)) setChosen(chosen.filter((other) => other !== id))
    else setChosen([...chosen, id])
  }

  return (
    <Page>
      <ChangeList changes={changes} chosen={chosen} onChoose={choose} />
    </Page>
  )
}
