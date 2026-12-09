export interface MockAudioPlayer {
  play: () => void;
  pause: () => void;
  remove: () => void;
  release: () => void;
  seekTo: (seconds: number) => Promise<void>;
  volume?: number;
}

let lastCreatedPlayer: MockAudioPlayer | null = null;
let playCallCount = 0;

export function createAudioPlayer(_source?: unknown): MockAudioPlayer {
  const player: MockAudioPlayer = {
    play: () => {
      playCallCount += 1;
    },
    pause: () => undefined,
    remove: () => undefined,
    release: () => undefined,
    seekTo: async () => undefined,
    volume: 1,
  };
  lastCreatedPlayer = player;
  return player;
}

export function getAudioShimStats(): { playCallCount: number; hasPlayer: boolean } {
  return { playCallCount, hasPlayer: lastCreatedPlayer !== null };
}

export function resetAudioShimStats(): void {
  playCallCount = 0;
  lastCreatedPlayer = null;
}

export async function setAudioModeAsync(): Promise<void> {
  return undefined;
}
