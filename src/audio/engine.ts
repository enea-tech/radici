import * as Tone from 'tone'
import { preferPlaybackSession } from './iosSession'

function resumeIfSuspended(): void {
  const context = Tone.getContext()
  if (context.state !== 'running') void context.resume()
}

let listenersAdded = false

/**
 * Accende l'audio. Va chiamata dentro un tocco o un click: i browser
 * non permettono di far partire il suono senza un gesto dell'utente.
 */
export async function unlockAudio(): Promise<void> {
  preferPlaybackSession()
  await Tone.start()

  if (!listenersAdded) {
    listenersAdded = true
    // iOS sospende l'audio quando lasci l'app: al ritorno, o al primo tocco, lo riaccendiamo.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') resumeIfSuspended()
    })
    document.addEventListener('pointerdown', resumeIfSuspended)
  }
}

/** false nei rari browser senza audio web: meglio dirlo subito che fallire in silenzio. */
export function isAudioSupported(): boolean {
  return 'AudioContext' in window || 'webkitAudioContext' in window
}

export function isAudioRunning(): boolean {
  return Tone.getContext().state === 'running'
}
