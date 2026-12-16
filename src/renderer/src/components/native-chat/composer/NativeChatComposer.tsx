import { NativeChatTextAttachmentScope } from '../media/text/NativeChatTextAttachments'
import { forwardRef } from 'react'
import { PasseroComposerChatProvider } from '@/passero/composer/ChatPlusMenu'
import { NativeChatComposerPane } from './NativeChatComposerPane'
import type {
  NativeChatComposerHandle,
  NativeChatComposerProps
} from './native-chat-composer-types'

export const NativeChatComposer = forwardRef<NativeChatComposerHandle, NativeChatComposerProps>(
  function NativeChatComposer(props, ref): React.JSX.Element {
    return (
      <NativeChatTextAttachmentScope enabled draftScopeKey={props.draftScopeKey ?? props.paneKey}>
        <PasseroComposerChatProvider
          tabId={props.terminalTabId}
          worktreeId={props.structuredTransport?.worktreeId}
        >
          <NativeChatComposerPane {...props} ref={ref} />
        </PasseroComposerChatProvider>
      </NativeChatTextAttachmentScope>
    )
  }
)
