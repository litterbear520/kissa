import { defineFixture } from '@/component-fixtures/component-fixture'
import { NativeChatMcpTrayView } from '@/components/native-chat/mcp/NativeChatMcpTray'
import { i18n, loadRendererUiLanguage } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import type { AgentSessionMcpServer } from '../../../../shared/agent-session/options/protocol/agent-session-mcp'
import { DetailsSectionRow, DetailsTrayFrame } from './details-rows'
import { useDetailsStore } from './details-state'

function server(
  name: string,
  status: AgentSessionMcpServer['status'],
  fields: Partial<AgentSessionMcpServer> = {}
): AgentSessionMcpServer {
  return {
    name,
    status,
    source: null,
    toolCount: null,
    error: null,
    canSignIn: false,
    canReconnect: false,
    canToggle: true,
    ...fields
  }
}

const SERVERS: AgentSessionMcpServer[] = [
  server('github', 'needs-auth', { source: 'claudeai', canSignIn: true }),
  server('linear', 'failed', {
    source: 'project',
    error: 'connection refused',
    canReconnect: true
  }),
  server('context7', 'connected', { source: 'user', toolCount: 2 }),
  server('volcengine', 'connected', { source: 'plugin', toolCount: 12 }),
  server('figma', 'disabled', { source: 'user' })
]

function connectors(language: 'en' | 'zh') {
  return defineFixture({
    width: 300,
    setup: () => {
      useDetailsStore.setState((s) => ({ expanded: { ...s.expanded, connectors: true } }))
    },
    interact: async () => {
      await loadRendererUiLanguage(language)
      useAppStore.setState(({ settings }) =>
        settings ? { settings: { ...settings, uiLanguage: language } } : {}
      )
      await i18n.changeLanguage(language)
    },
    render: () => (
      <div className="bg-app-canvas px-3 py-3 text-foreground">
        <DetailsSectionRow section="connectors" title={language === 'zh' ? '连接器' : 'Connectors'}>
          <DetailsTrayFrame>
            <NativeChatMcpTrayView
              state={{
                result: { status: 'ok' },
                servers: SERVERS,
                pending: null,
                signIn: null,
                failure: null
              }}
              agentLabel="Claude Code"
              runtime="local"
              run={() => {}}
              retry={() => {}}
              retrying={false}
              dismissSignIn={() => {}}
              openUrl={() => {}}
              onClose={() => {}}
              manageServers={() => {}}
            />
          </DetailsTrayFrame>
        </DetailsSectionRow>
      </div>
    )
  })
}

export const connectorsOpen = connectors('zh')
export const connectorsOpenEnglish = connectors('en')
