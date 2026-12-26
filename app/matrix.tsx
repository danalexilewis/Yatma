import { router } from 'expo-router'
import { at, change, service, today, useWorkspace } from '../client.ts'
import { MatrixBoard } from '../components/MatrixBoard.tsx'
import { Page } from '../components/internal/Page.tsx'

// Every open task, sorted by how important it is and how soon it's needed.
export function Matrix() {
  useWorkspace()
  return (
    <Page>
      <MatrixBoard
        rows={service.listTasks({ today: today(), show: 'open' })}
        onSort={(taskId, quadrant) => change(() => service.sortTask({ ...at(), taskId, quadrant }))}
        onOpen={(taskId) => router.push(`/tasks/${taskId}`)}
      />
    </Page>
  )
}

export default Matrix
