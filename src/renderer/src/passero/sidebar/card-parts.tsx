import type { WorktreeCardController } from '@/components/sidebar/workspace-card/controller/use-worktree-card-controller'
import { cardElement } from '@/components/sidebar/workspace-card/template/card-template-compiler'
import { WorkspaceNewChatButton } from './WorkspaceNewChatButton'

const part = cardElement<WorktreeCardController>

/** Passero's workspace card elements, named by default-workspace-card.json. */
export const PASSERO_CARD_PARTS = {
  PasseroNewChat: part([], (_props, _children, card) => <WorkspaceNewChatButton card={card} />)
}
