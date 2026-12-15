import React, { useContext } from 'react'
import { VaultSessionRow } from '@/components/right-sidebar/ai-vault/session-list/AiVaultSessionRow'
import { SessionPageRow } from './SessionPageRow'
import { OnSessionsPageContext } from './sessions-page'

export function SessionRowSwitch(
  props: React.ComponentProps<typeof VaultSessionRow>
): React.JSX.Element {
  return useContext(OnSessionsPageContext) ? (
    <SessionPageRow {...props} />
  ) : (
    <VaultSessionRow {...props} />
  )
}
