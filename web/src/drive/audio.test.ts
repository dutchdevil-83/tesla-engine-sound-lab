import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DriveAudio } from './audio';

class FakeContext extends EventTarget {
  static latest: FakeContext;
  state = 'suspended';
  currentTime = 0.123;
  destination = {};
  audioWorklet = { addModule: vi.fn(async () => {}) };
  constructor() { super(); FakeContext.latest = this; }
  async resume() { this.state = 'running'; }
  close = vi.fn(async () => { this.state = 'closed'; });
}
class FakeNode extends EventTarget {
  static latest: FakeNode;
  port = { postMessage: vi.fn(), close: vi.fn() };
  connect = vi.fn();
  disconnect = vi.fn();
  constructor() { super(); FakeNode.latest = this; }
}

beforeEach(() => {
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('AudioWorkletNode', FakeNode);
});
afterEach(() => vi.unstubAllGlobals());

it('timestamps motion, mutes before disconnection and closes only once', async () => {
  const audio = new DriveAudio(vi.fn());
  audio.setPops(0.65);
  await audio.start('i5_turbo');
  const ctx = FakeContext.latest, node = FakeNode.latest;
  expect(ctx.audioWorklet.addModule).toHaveBeenCalledOnce();
  expect(node.port.postMessage).toHaveBeenCalledWith({type:'pops',value:0.65});
  await expect(audio.start('i5_turbo')).rejects.toThrow();
  audio.setVolume(0.1); audio.setProfile('v12'); audio.setTone(1,1);
  audio.update(3400,0.5);
  expect(node.port.postMessage).toHaveBeenCalledWith({type:'motion',rpm:3400,load:0.5,observedAt:ctx.currentTime});
  await Promise.all([audio.stop(),audio.stop()]);
  expect(node.port.postMessage).toHaveBeenLastCalledWith({type:'mute',value:true});
  expect(ctx.close).toHaveBeenCalledOnce();
});
it.each(['suspended','interrupted'])('releases interrupted context (%s) and permits a fresh start', async state => {
  const onInterrupted = vi.fn();
  const audio = new DriveAudio(onInterrupted);
  await audio.start('v12');
  const ctx = FakeContext.latest;
  ctx.state = state; ctx.dispatchEvent(new Event('statechange'));
  expect(onInterrupted).toHaveBeenCalledOnce();
  await audio.stop();
  expect(ctx.state).toBe('closed');
  await audio.start('v8_na');
  await audio.stop();
});
it('cancels a pending worklet load and never reconnects a stopped context', async () => {
  let finish: (()=>void) | undefined;
  class SlowContext extends FakeContext {
    audioWorklet = {addModule:vi.fn(() => new Promise<void>(r=>{finish=r}))};
  }
  vi.stubGlobal('AudioContext', SlowContext);
  const audio = new DriveAudio(vi.fn());
  const pending = audio.start('v12');
  const rejection = expect(pending).rejects.toThrow('cancelled');
  await audio.stop();
  finish?.();
  await rejection;
  expect(FakeContext.latest.close).toHaveBeenCalledOnce();
});
