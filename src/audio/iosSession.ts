// Safari espone navigator.audioSession (iOS 17+); gli altri browser no.
type ConAudioSession = { audioSession?: { type: string } }

/**
 * Su iPhone "playback" fa suonare l'audio anche con l'interruttore silenzioso attivo.
 * Restituisce true se il browser supporta la regolazione.
 */
export function preferPlaybackSession(nav: ConAudioSession = navigator as ConAudioSession): boolean {
  if (!nav.audioSession) return false
  nav.audioSession.type = 'playback'
  return true
}

/** Col microfono acceso serve "play-and-record": iOS può abbassare le casse o passare all'auricolare */
export function recordSession(nav: ConAudioSession = navigator as ConAudioSession) {
  if (nav.audioSession) nav.audioSession.type = 'play-and-record'
}
