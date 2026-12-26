import { focusDomain } from './domains/focus.domain.ts'
import { historyDomain } from './domains/history.domain.ts'
import { projectsDomain } from './domains/projects.domain.ts'
import { reviewDomain } from './domains/review.domain.ts'
import { routinesDomain } from './domains/routines.domain.ts'
import { tasksDomain } from './domains/tasks.domain.ts'
import { todayDomain } from './domains/today.domain.ts'
export const domains = {
  tasks: tasksDomain,
  projects: projectsDomain,
  today: todayDomain,
  focus: focusDomain,
  review: reviewDomain,
  routines: routinesDomain,
  history: historyDomain,
}
export const domainNames = Object.keys(domains) as (keyof typeof domains)[]
