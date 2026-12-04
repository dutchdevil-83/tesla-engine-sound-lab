import { DriveVoice, type AudioCommand } from './audio-engine';
import type { EngineProfile } from './profiles';

declare const sampleRate: number;
declare const currentTime: number;
declare class AudioWorkletProcessor { readonly port: MessagePort }
declare function registerProcessor(name: string, processor: typeof EngineProcessor): void;

class EngineProcessor extends AudioWorkletProcessor {
  private readonly voice: DriveVoice;
  constructor(options: {processorOptions: {profile: EngineProfile}}) {
    super();
    this.voice = new DriveVoice(sampleRate, options.processorOptions.profile);
    this.port.onmessage = ({ data }: MessageEvent<AudioCommand>) => this.voice.command(data, currentTime);
  }
  process(_inputs: Float32Array[][], outputs: Float32Array[][]) {
    this.voice.render(outputs[0][0]);
    return true;
  }
}
registerProcessor('drive-engine-v1', EngineProcessor);
