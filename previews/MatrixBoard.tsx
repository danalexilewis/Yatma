import { useState } from 'react'
import { service, today } from '../client.ts'
import { MatrixBoard } from '../components/MatrixBoard.tsx'
import { Page } from '../components/internal/Page.tsx'
import type { Quadrant } from '../schema.ts'

// Strata previews the sample tasks. Moves here are not saved.
export function Preview() {
  const [rows, setRows] = useState(service.listTasks({ today: today(), show: 'open' }))

  function sort(taskId: string, quadrant: Quadrant | null) {
    setRows(rows.map((row) => {
      if (row.task.id !== taskId) return row
      return { ...row, task: { ...row.task, quadrant } }
    }))
  }

  return (
    <Page>
      <MatrixBoard rows={rows} onSort={sort} onOpen={() => {}} />
    </Page>
  )
}
