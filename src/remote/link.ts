/**
 * Transport temps réel entre la TV et les téléphones.
 *
 * - En ligne : Supabase Realtime **Broadcast** (aucune table, aucun compte requis :
 *   la clé anon suffit). Canal `gag-tv-<CODE>`.
 * - Sans Supabase (ou `?link=local`) : BroadcastChannel, pratique pour tester
 *   TV + téléphones dans des onglets du même navigateur.
 */
import { supabase, supabaseConfigured } from '../core/supabase'
import { parseLinkMessage, type LinkMessage } from './protocol'

export type LinkStatus = 'connecting' | 'online' | 'error' | 'closed'

export interface Link {
  readonly kind: 'supabase' | 'local'
  send(msg: LinkMessage): void
  close(): void
}

export interface LinkHandlers {
  onMessage: (msg: LinkMessage) => void
  onStatus?: (status: LinkStatus) => void
}

const EVENT = 'm'

export function channelName(code: string): string {
  return `gag-tv-${code.toUpperCase()}`
}

function wantsLocal(): boolean {
  if (typeof window === 'undefined') return true
  return new URLSearchParams(window.location.search).get('link') === 'local'
}

export function openLink(code: string, handlers: LinkHandlers): Link {
  if (supabaseConfigured && supabase && !wantsLocal()) return openSupabaseLink(code, handlers)
  return openLocalLink(code, handlers)
}

function deliver(raw: unknown, handlers: LinkHandlers) {
  const msg = parseLinkMessage(raw)
  if (msg) handlers.onMessage(msg)
}

export function openLocalLink(code: string, handlers: LinkHandlers): Link {
  const bc = new BroadcastChannel(channelName(code))
  bc.onmessage = (e: MessageEvent) => deliver(e.data, handlers)
  // BroadcastChannel est prêt immédiatement
  queueMicrotask(() => handlers.onStatus?.('online'))
  return {
    kind: 'local',
    send: (msg) => bc.postMessage(msg),
    close: () => {
      bc.close()
      handlers.onStatus?.('closed')
    },
  }
}

function openSupabaseLink(code: string, handlers: LinkHandlers): Link {
  const client = supabase!
  const channel = client.channel(channelName(code), {
    config: { broadcast: { self: false, ack: false } },
  })
  let ready = false
  const pending: LinkMessage[] = []

  channel.on('broadcast', { event: EVENT }, ({ payload }) => deliver(payload, handlers))
  channel.subscribe((status) => {
    if (status === 'SUBSCRIBED') {
      ready = true
      handlers.onStatus?.('online')
      for (const m of pending.splice(0)) void channel.send({ type: 'broadcast', event: EVENT, payload: m })
    } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      ready = false
      handlers.onStatus?.('error')
    } else if (status === 'CLOSED') {
      ready = false
      handlers.onStatus?.('closed')
    }
  })
  handlers.onStatus?.('connecting')

  return {
    kind: 'supabase',
    send: (msg) => {
      if (!ready) {
        pending.push(msg)
        if (pending.length > 50) pending.shift()
        return
      }
      void channel.send({ type: 'broadcast', event: EVENT, payload: msg })
    },
    close: () => {
      void client.removeChannel(channel)
    },
  }
}
