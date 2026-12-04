import { createContext, useContext } from 'react';
import { getSkinConfig } from './skins.js';

export const SkinContext = createContext({
  skinId: 'instrument',
  skin: getSkinConfig(),
  setSkinId: () => {},
});

export function useSkin() {
  return useContext(SkinContext);
}
