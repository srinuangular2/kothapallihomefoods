class OrderAlertAudioService {
  private ctx: AudioContext | null = null;
  private loopTimer: number | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.stopLoop();
    }
  }

  public playChimeOnce() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Crisp Zomato Partner-inspired double bell chime (E5 -> A5 -> C#6)
    const notes = [
      { freq: 659.25, start: 0, dur: 0.16, gain: 0.2 },
      { freq: 880, start: 0.14, dur: 0.18, gain: 0.22 },
      { freq: 1108.73, start: 0.3, dur: 0.35, gain: 0.18 },
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.0001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(n.gain, now + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.05);
    }
  }

  public startLoop() {
    if (this.muted || this.loopTimer !== null) return;
    this.playChimeOnce();
    this.loopTimer = window.setInterval(() => {
      if (!this.muted) {
        this.playChimeOnce();
      }
    }, 2600);
  }

  public stopLoop() {
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }

  public async sendBrowserNotification(title: string, body: string) {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      if (Notification.permission === 'granted') {
        new Notification(title, { body, icon: '/pwa-192x192.png' });
      } else if (Notification.permission === 'default') {
        const perm = await Notification.requestPermission();
        if (perm === 'granted') {
          new Notification(title, { body, icon: '/pwa-192x192.png' });
        }
      }
    } catch {
      // ignore sandbox permission restrictions
    }
  }
}

export const alertAudio = new OrderAlertAudioService();
