import { useState } from 'react'
import { at, service } from '../client.ts'
import { StackRow } from '../components/StackRow.tsx'
import { Page } from '../components/internal/Page.tsx'
import { Note } from '../components/internal/parts.tsx'

// Strata previews the first rows of today's sample stack.
export function Preview() {
  const [openId, setOpenId] = useState('')

  function toggle(entryId: string) {
    if (entryId === openId) setOpenId('')
    else setOpenId(entryId)
  }

  return (
    <Page>
      {service.viewDay(at()).stack.slice(0, 5).map((item) => (
        <StackRow key={item.entry.id} item={item} open={item.entry.id === openId} onToggle={() => toggle(item.entry.id)} onFinish={() => {}}>
          <Note>The screen puts its options here.</Note>
        </StackRow>
      ))}
    </Page>
  )
}
