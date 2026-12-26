import { router, type Href } from 'expo-router'
import { Page } from './Page.tsx'
import { Button, Section } from './parts.tsx'

const words: Record<Props['what'], { title: string; note: string; href: Href; way: string }> = {
  task: {
    title: 'That task isn’t here',
    note: 'It may have been undone, or the link is from another device. Yatma keeps your tasks on the device you made them on.',
    href: '/tasks',
    way: 'Your tasks',
  },
  project: {
    title: 'That project isn’t here',
    note: 'It may have been undone, or the link is from another device. Yatma keeps your projects on the device you made them on.',
    href: '/projects',
    way: 'Your projects',
  },
  page: {
    title: 'There is nothing at that address',
    note: 'Check the link, or start from today.',
    href: '/',
    way: 'Go to Today',
  },
}

type Props = { what: 'task' | 'project' | 'page' }

// What a link opens when it leads to something that isn’t there, or not any more.
export function Gone({ what }: Props) {
  const { title, note, href, way } = words[what]
  return (
    <Page>
      <Section title={title} note={note}>
        <Button label={way} kind="main" onPress={() => router.replace(href)} />
      </Section>
    </Page>
  )
}
