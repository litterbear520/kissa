import Landing from '@/components/onboarding/landing/Landing'
import NewChatPage from './NewChatPage'
import { passeroKeepsEmptyWorkspaces } from './empty-workspace-policy'

// Paired web clients keep Orca's landing until the user decides about web and mobile.
export default function HomeOrLanding(): React.JSX.Element {
  return passeroKeepsEmptyWorkspaces() ? <NewChatPage /> : <Landing />
}
