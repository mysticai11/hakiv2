import React, { useEffect, useMemo } from 'react';
import { getSkinConfig, applySkinAttribute } from './skins.js';
import { SkinContext } from './useSkin.js';

export function SkinProvider({ children }) {
  useEffect(() => {
    applySkinAttribute();
  }, []);

  const value = useMemo(
    () => ({
      skinId: 'instrument',
      skin: getSkinConfig(),
      setSkinId: () => applySkinAttribute(),
    }),
    []
  );

  return <SkinContext.Provider value={value}>{children}</SkinContext.Provider>;
}
