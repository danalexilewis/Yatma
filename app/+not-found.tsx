import { Stack } from 'expo-router'
import { Gone } from '../components/internal/Gone.tsx'

// Any address that Yatma doesn’t have.
export function NotFound() {
  return (
    <>
      <Stack.Screen options={{ title: 'Not found' }} />
      <Gone what="page" />
    </>
  )
}

export default NotFound
