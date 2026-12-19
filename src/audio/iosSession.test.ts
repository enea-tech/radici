import { describe, expect, it } from 'vitest'
import { preferPlaybackSession } from './iosSession'

describe('preferPlaybackSession', () => {
  it('su Safari imposta la sessione audio su "playback"', () => {
    const nav = { audioSession: { type: 'auto' } }
    expect(preferPlaybackSession(nav)).toBe(true)
    expect(nav.audioSession.type).toBe('playback')
  })

  it('sugli altri browser non fa niente e non si rompe', () => {
    expect(preferPlaybackSession({})).toBe(false)
  })
})
