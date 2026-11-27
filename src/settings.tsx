import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getSettings, saveSettings } from './lib/db';
import type { Settings } from './lib/types';
import { useUser } from './auth';

const Ctx = createContext<{ settings: Settings; save: (s: Settings) => Promise<void> }>({
  settings: {},
  save: async () => {},
});

export function SettingsProvider({ children }: { children: ReactNode }) {
  const user = useUser();
  const [settings, setSettings] = useState<Settings>({});
  useEffect(() => {
    getSettings(user.uid).then(setSettings).catch(() => {});
  }, [user.uid]);
  const save = useCallback(
    async (s: Settings) => {
      setSettings((old) => ({ ...old, ...s }));
      await saveSettings(user.uid, s);
    },
    [user.uid],
  );
  return <Ctx.Provider value={{ settings, save }}>{children}</Ctx.Provider>;
}

export const useSettings = () => useContext(Ctx);
