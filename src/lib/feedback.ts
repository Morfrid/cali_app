/** Alertes de fin de repos : bip WebAudio + vibration + wake lock écran. Tout est optionnel et sans exception. */
let ctx: AudioContext | null = null

/** À appeler dans un geste utilisateur (clic) pour autoriser le son sur iOS/Android. */
export function unlockAudio() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    ctx ??= new AC()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch { /* ignore */ }
}

export function beep(times = 3) {
  try {
    if (ctx) {
      for (let i = 0; i < times; i++) {
        const t = ctx.currentTime + i * 0.22
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.frequency.value = 880
        gain.gain.setValueAtTime(0.0001, t)
        gain.gain.exponentialRampToValueAtTime(0.4, t + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16)
        osc.connect(gain).connect(ctx.destination)
        osc.start(t)
        osc.stop(t + 0.18)
      }
    }
    navigator.vibrate?.([200, 100, 200, 100, 300])
  } catch { /* ignore */ }
}

export async function requestWakeLock(): Promise<{ release: () => void }> {
  try {
    const lock = await navigator.wakeLock?.request('screen')
    return { release: () => void lock?.release().catch(() => {}) }
  } catch {
    return { release: () => {} }
  }
}
