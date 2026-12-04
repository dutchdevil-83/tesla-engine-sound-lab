/// <reference types="vite/client" />
import workletUrl from './audio.worklet.ts?worker&url';
import type { AudioCommand } from './audio-engine';
import { getProfile } from './profiles';

/** One explicit user gesture starts one foreground audio session. */
export class DriveAudio {
  private context?: AudioContext;
  private node?: AudioWorkletNode;
  private cancelStart?: () => void;
  private closing?: Promise<void>;
  private volume = 0.2;
  private muted = true;
  private harmonics = 0.5;
  private turbo = 0.5;
  private pops = 0.25;

  constructor(private readonly onInterrupted: () => void) {}

  private send(command: AudioCommand) { this.node?.port.postMessage(command); }

  private interrupted = () => {
    if (!this.context) return;
    void this.stop().catch(() => {});
    this.onInterrupted();
  };

  private stateChanged = () => {
    const state: string | undefined = this.context?.state;
    if (state === 'closed' || state === 'interrupted' || (state === 'suspended' && this.node)) {
      this.interrupted();
    }
  };

  async start(profileId: string) {
    if (this.context || this.closing) throw new Error('Wait for the current engine to stop.');
    const profile = getProfile(profileId);
    if (typeof AudioContext === 'undefined') throw new Error('Web Audio is unavailable on this device.');
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.context = ctx;
    ctx.addEventListener('statechange', this.stateChanged);
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!ctx.audioWorklet) throw new Error('Engine audio requires HTTPS or localhost and AudioWorklet support.');
      const cancelled = new Promise<never>((_, reject) => {
        this.cancelStart = () => reject(new Error('Audio start cancelled.'));
        timeout = setTimeout(() => reject(new Error('Audio did not start. Check the output device and tap Start engine again.')), 8000);
      });
      // Call resume synchronously within the initiating gesture.
      await Promise.race([Promise.all([ctx.resume(), ctx.audioWorklet.addModule(workletUrl)]), cancelled]);
      if (this.context !== ctx || ctx.state !== 'running') throw new Error('Audio interrupted. Tap Start engine again.');
      const node = new AudioWorkletNode(ctx, 'drive-engine-v1', {
        numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: { profile },
      });
      this.node = node;
      node.addEventListener('processorerror', this.interrupted);
      this.send({ type: 'volume', value: this.volume });
      this.send({ type: 'mute', value: this.muted });
      this.send({ type: 'tone', harmonics: this.harmonics, turbo: this.turbo });
      this.send({ type: 'pops', value: this.pops });
      node.connect(ctx.destination);
    } catch (error) {
      if (this.context === ctx) await this.stop();
      throw error;
    } finally {
      clearTimeout(timeout);
      if (this.context === ctx) this.cancelStart = undefined;
    }
  }

  update(rpm: number, load: number) {
    if (this.context) this.send({ type: 'motion', rpm, load, observedAt: this.context.currentTime });
  }
  setProfile(id: string) { this.send({ type: 'profile', profile: getProfile(id) }); }
  setVolume(value: number) {
    this.volume = value;
    this.send({ type: 'volume', value });
  }
  setMuted(value: boolean) {
    if (this.muted === value) return;
    this.muted = value;
    this.send({ type: 'mute', value });
  }
  setTone(harmonics: number, turbo: number) {
    this.harmonics = harmonics;
    this.turbo = turbo;
    this.send({ type: 'tone', harmonics, turbo });
  }

  setPops(value: number) {
    this.pops = value;
    this.send({ type: 'pops', value });
  }

  stop(): Promise<void> {
    const ctx = this.context, node = this.node;
    if (!ctx) return this.closing ?? Promise.resolve();
    this.context = undefined;
    this.node = undefined;
    this.cancelStart?.();
    this.cancelStart = undefined;
    ctx.removeEventListener('statechange', this.stateChanged);
    node?.removeEventListener('processorerror', this.interrupted);
    const release = async () => {
      try {
        if (node && ctx.state === 'running') {
          node.port.postMessage({ type: 'mute', value: true } satisfies AudioCommand);
          await new Promise(resolve => setTimeout(resolve, 65)); // fade completes within 40 ms
        }
      } finally {
        try {
          node?.disconnect();
          node?.port.close();
        } finally {
          if (ctx.state !== 'closed') await ctx.close();
        }
      }
    };
    this.closing = release().finally(() => { this.closing = undefined; });
    return this.closing;
  }
}
