import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { logout, useUser } from '../auth';
import { useMapStyle, useSettings } from '../settings';
import { MAP_STYLES } from '../lib/mapStyles';
export function SettingsPage() {
    const user = useUser();
    const { settings, save } = useSettings();
    const mapStyle = useMapStyle();
    const [ftp, setFtp] = useState('');
    const [weight, setWeight] = useState('');
    const [maxHr, setMaxHr] = useState('');
    const [saved, setSaved] = useState(false);
    useEffect(() => {
        setFtp(settings.ftp ? String(settings.ftp) : '');
        setWeight(settings.weightKg ? String(settings.weightKg).replace('.', ',') : '');
        setMaxHr(settings.maxHr ? String(settings.maxHr) : '');
    }, [settings]);
    const num = (s) => {
        const v = parseFloat(s.replace(',', '.'));
        return Number.isFinite(v) && v > 0 ? v : undefined;
    };
    return (_jsxs("div", { className: "settings-page", children: [_jsx("h1", { children: "Impostazioni" }), _jsxs("form", { className: "card form", onSubmit: async (e) => {
                    e.preventDefault();
                    const s = {
                        ftp: num(ftp) ?? null,
                        weightKg: num(weight) ?? null,
                        maxHr: num(maxHr) ?? null,
                    };
                    await save(s);
                    setSaved(true);
                    setTimeout(() => setSaved(false), 2000);
                }, children: [_jsxs("label", { children: ["FTP (W)", _jsx("input", { inputMode: "numeric", value: ftp, onChange: (e) => setFtp(e.target.value), placeholder: "es. 250" })] }), _jsxs("label", { children: ["Peso (kg)", _jsx("input", { inputMode: "decimal", value: weight, onChange: (e) => setWeight(e.target.value), placeholder: "es. 70,5" })] }), _jsxs("label", { children: ["Frequenza cardiaca massima (bpm)", _jsx("input", { inputMode: "numeric", value: maxHr, onChange: (e) => setMaxHr(e.target.value), placeholder: "es. 185" })] }), _jsx("button", { className: "btn primary", children: saved ? 'Salvato' : 'Salva' })] }), _jsxs("div", { className: "card form", children: [_jsx("h3", { children: "Mappa predefinita" }), _jsx("p", { className: "muted", children: "Si usa nella mappa delle uscite e nelle anteprime della home e dei segmenti." }), _jsx("div", { className: "map-choice", children: MAP_STYLES.map((m) => (_jsxs("button", { type: "button", className: 'map-option' + (mapStyle === m.id ? ' on' : ''), onClick: () => save({ mapStyle: m.id }), "aria-pressed": mapStyle === m.id, children: [_jsx("img", { src: m.tile(12, 2164, 1464), alt: "", loading: "lazy" }), _jsx("span", { children: m.label })] }, m.id))) })] }), _jsxs("div", { className: "card", children: [_jsxs("p", { children: ["Accesso come ", _jsx("b", { children: user.email })] }), _jsx("button", { className: "btn ghost", onClick: logout, children: "Esci" })] })] }));
}
