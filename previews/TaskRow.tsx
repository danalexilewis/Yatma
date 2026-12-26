import { service, today } from '../client.ts'
import { TaskRow } from '../components/TaskRow.tsx'
import { Page } from '../components/internal/Page.tsx'

// Strata previews a few open tasks, and one that is finished.
export function Preview() {
  const open = service.listTasks({ today: today(), show: 'open' }).slice(0, 5)
  const done = service.listTasks({ today: today(), show: 'done' }).slice(0, 1)
  return (
    <Page>
      {[...open, ...done].map((row) => (
        <TaskRow key={row.task.id} row={row} today={today()} onOpen={() => {}} onTick={() => {}} />
      ))}
    </Page>
  )
}
