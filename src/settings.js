import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getSettings, saveSettings } from './lib/db';
import { useUser } from './auth';
import { DEFAULT_MAP_STYLE, localMapStyle, rememberMapStyle } from './lib/mapStyles';
const Ctx = createContext({
    settings: {},
    save: async () => { },
});
export function SettingsProvider({ children }) {
    const user = useUser();
    const [settings, setSettings] = useState(() => ({ mapStyle: localMapStyle() }));
    useEffect(() => {
        getSettings(user.uid)
            .then((s) => {
            setSettings((old) => ({ ...old, ...s }));
            rememberMapStyle(s.mapStyle);
        })
            .catch(() => { });
    }, [user.uid]);
    const save = useCallback(async (s) => {
        setSettings((old) => ({ ...old, ...s }));
        rememberMapStyle(s.mapStyle);
        await saveSettings(user.uid, s);
    }, [user.uid]);
    return _jsx(Ctx.Provider, { value: { settings, save }, children: children });
}
export const useSettings = () => useContext(Ctx);
/** Tipo di mappa scelto nelle impostazioni. */
export const useMapStyle = () => useContext(Ctx).settings.mapStyle ?? DEFAULT_MAP_STYLE;
