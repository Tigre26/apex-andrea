import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getSettings, saveSettings } from './lib/db';
import type { Settings } from './lib/types';
import { useUser } from './auth';
import { applyTheme } from './lib/theme';
import { DEFAULT_MAP_STYLE, localMapStyle, rememberMapStyle, type MapStyle } from './lib/mapStyles';

const Ctx = createContext<{ settings: Settings; save: (s: Settings) => Promise<void> }>({
  settings: {},
  save: async () => {},
});

export function SettingsProvider({ children }: { children: ReactNode }) {
  const user = useUser();
  const [settings, setSettings] = useState<Settings>(() => ({ mapStyle: localMapStyle() }));
  useEffect(() => {
    getSettings(user.uid)
      .then((s) => {
        setSettings((old) => ({ ...old, ...s }));
        rememberMapStyle(s.mapStyle);
        applyTheme(s.theme, s.colors);
      })
      .catch(() => {});
  }, [user.uid]);
  const save = useCallback(
    async (s: Settings) => {
      setSettings((old) => {
        const next = { ...old, ...s };
        if ('theme' in s || 'colors' in s) applyTheme(next.theme, next.colors);
        return next;
      });
      rememberMapStyle(s.mapStyle);
      await saveSettings(user.uid, s);
    },
    [user.uid],
  );
  return <Ctx.Provider value={{ settings, save }}>{children}</Ctx.Provider>;
}

export const useSettings = () => useContext(Ctx);

/** Tipo di mappa scelto nelle impostazioni. */
export const useMapStyle = (): MapStyle => useContext(Ctx).settings.mapStyle ?? DEFAULT_MAP_STYLE;
