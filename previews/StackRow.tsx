import { useState } from 'react'
import { at, service } from '../client.ts'
import { StackRow } from '../components/StackRow.tsx'
import { Page } from '../components/internal/Page.tsx'
import { Note } from '../components/internal/parts.tsx'

// Strata previews the first rows of today's sample stack.
export function Preview() {
  const [openId, setOpenId] = useState('')
  const [swipedId, setSwipedId] = useState('')

  function toggle(entryId: string) {
    if (entryId === openId) setOpenId('')
    else setOpenId(entryId)
  }

  function swipe(entryId: string, swiped: boolean) {
    if (swiped) setSwipedId(entryId)
    else setSwipedId('')
  }

  return (
    <Page>
      {service.viewDay(at()).stack.slice(0, 5).map((item) => (
        <StackRow
          key={item.entry.id}
          item={item}
          open={item.entry.id === openId}
          onToggle={() => toggle(item.entry.id)}
          onFinish={() => {}}
          onStep={() => {}}
          right={[{ label: 'Start', onPress: () => {} }]}
          left={[{ label: 'Tomorrow', onPress: () => {} }]}
          swiped={item.entry.id === swipedId}
          onSwipe={(swiped) => swipe(item.entry.id, swiped)}
        >
          <Note>The screen puts its options here.</Note>
        </StackRow>
      ))}
    </Page>
  )
}
