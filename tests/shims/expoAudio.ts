export function createAudioPlayer(): { play: () => void; release: () => void } {
  return { play: () => undefined, release: () => undefined };
}

export async function setAudioModeAsync(): Promise<void> {
  return undefined;
}
