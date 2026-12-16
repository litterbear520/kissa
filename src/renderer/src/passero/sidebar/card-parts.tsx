import { Folder, GitBranch, House } from 'lucide-react'
import type { WorktreeCardController } from '@/components/sidebar/workspace-card/controller/use-worktree-card-controller'
import { cardElement } from '@/components/sidebar/workspace-card/template/card-template-compiler'
import { WorkspaceNewChatButton } from './WorkspaceNewChatButton'

const part = cardElement<WorktreeCardController>

/** A line row's leading mark: home for the main worktree, a folder for folder workspaces, else a branch. */
function WorkspaceGlyph({ card }: { card: WorktreeCardController }): React.JSX.Element {
  const Icon = card.isFolder ? Folder : card.worktree.isMainWorktree ? House : GitBranch
  return <Icon className="size-[13px] shrink-0 text-muted-foreground" strokeWidth={1.75} />
}

export const PASSERO_CARD_PARTS = {
  PasseroNewChat: part([], (_props, _children, card) => <WorkspaceNewChatButton card={card} />),
  PasseroWorkspaceGlyph: part([], (_props, _children, card) => <WorkspaceGlyph card={card} />)
}
