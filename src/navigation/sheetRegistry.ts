/**
 * Active Sheet Stack Registry
 *
 * Synchronizes mounted modal sheets (including native Android `TrueSheet` instances)
 * with the 5-level Android Back Arbiter (`keypad -> sheet -> stack -> tab -> exit`).
 */

interface SheetEntry {
  readonly id: string;
  readonly close: () => void;
}

const activeSheets: SheetEntry[] = [];

export function registerOpenSheet(id: string, close: () => void): void {
  const existingIdx = activeSheets.findIndex((s) => s.id === id);
  if (existingIdx >= 0) {
    activeSheets[existingIdx] = { id, close };
  } else {
    activeSheets.push({ id, close });
  }
}

export function unregisterOpenSheet(id: string): void {
  const idx = activeSheets.findIndex((s) => s.id === id);
  if (idx >= 0) {
    activeSheets.splice(idx, 1);
  }
}

export function hasAnyOpenSheet(): boolean {
  return activeSheets.length > 0;
}

export function closeTopmostOpenSheet(): boolean {
  const top = activeSheets[activeSheets.length - 1];
  if (!top) return false;
  top.close();
  return true;
}

export function clearSheetRegistryForTest(): void {
  activeSheets.length = 0;
}
