import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useUser } from '../auth';
import { garminConfigured, getGarminMeta, syncGarmin } from '../lib/garmin';
/** Pannello "Garmin Connect" nella pagina Importa. */
export function GarminSyncCard() {
    const user = useUser();
    const [prog, setProg] = useState(null);
    const [running, setRunning] = useState(false);
    const [fatal, setFatal] = useState(null);
    const [historyDone, setHistoryDone] = useState(null);
    const [lastSync, setLastSync] = useState();
    const abortRef = useRef(null);
    useEffect(() => {
        if (!garminConfigured)
            return;
        getGarminMeta(user.uid)
            .then((m) => {
            setHistoryDone(!!m.historyDone);
            setLastSync(m.lastSyncAt);
        })
            .catch(() => setHistoryDone(false));
    }, [user.uid, running]);
    if (!garminConfigured)
        return (_jsxs("div", { className: "card", children: [_jsx("h3", { children: "Garmin Connect" }), _jsxs("p", { className: "muted", children: ["Il collegamento automatico non \u00E8 ancora configurato: sul PC lancia ", _jsx("code", { children: "collega-garmin.bat" }), "."] })] }));
    async function start(mode) {
        if (running)
            return;
        setRunning(true);
        setFatal(null);
        const ac = new AbortController();
        abortRef.current = ac;
        try {
            await syncGarmin(user.uid, mode, setProg, ac.signal);
        }
        catch (e) {
            setFatal(e.message);
        }
        finally {
            setRunning(false);
        }
    }
    const pct = prog && prog.toImport ? Math.round((prog.processed / prog.toImport) * 100) : 0;
    return (_jsxs("div", { className: "card", children: [_jsx("h3", { children: "Garmin Connect" }), _jsxs("p", { className: "muted", children: [historyDone
                        ? 'Lo storico è già stato importato. Le uscite nuove arrivano da sole quando apri l\'app.'
                        : 'Scarica da Garmin tutte le tue uscite. Le uscite già presenti vengono saltate.', lastSync ? ` Ultima sincronizzazione: ${new Date(lastSync).toLocaleString('it-IT')}.` : ''] }), _jsxs("div", { className: "row-buttons", children: [_jsx("button", { className: "btn primary", disabled: running, onClick: () => start('new'), children: "Cerca uscite nuove" }), _jsx("button", { className: "btn", disabled: running, onClick: () => start('all'), children: historyDone ? 'Ricontrolla tutto lo storico' : 'Importa tutto lo storico' }), running && (_jsx("button", { className: "btn ghost small", onClick: () => abortRef.current?.abort(), children: "Interrompi" }))] }), prog && (_jsxs("div", { className: "import-progress", children: [prog.phase === 'list' && _jsxs("p", { children: ["Elenco delle uscite su Garmin\u2026 ", prog.listed, " trovate"] }), prog.phase !== 'list' && prog.toImport > 0 && (_jsxs(_Fragment, { children: [_jsx("div", { className: "progress", children: _jsx("div", { style: { width: `${pct}%` } }) }), _jsxs("p", { children: [prog.processed, " di ", prog.toImport, " ", prog.current && _jsxs("span", { className: "muted", children: ["\u00B7 ", prog.current] })] })] })), prog.waiting != null && (_jsxs("p", { className: "muted", children: ["Garmin chiede di rallentare: riprendo tra ", prog.waiting, " s\u2026"] })), _jsxs("ul", { className: "import-counts", children: [_jsxs("li", { children: [_jsx("b", { children: prog.imported }), " importate"] }), _jsxs("li", { children: [_jsx("b", { children: prog.duplicates }), " gi\u00E0 presenti"] }), _jsxs("li", { children: [_jsx("b", { children: prog.skipped }), " non attivit\u00E0"] }), _jsxs("li", { className: prog.errors.length ? 'error' : '', children: [_jsx("b", { children: prog.errors.length }), " errori"] })] }), prog.phase === 'done' && (_jsx("p", { children: prog.imported > 0 ? (_jsxs(_Fragment, { children: ["Fatto. ", _jsx(Link, { to: "/", children: "Vai alle uscite" })] })) : ('Nessuna uscita nuova.') })), prog.errors.length > 0 && (_jsxs("details", { children: [_jsx("summary", { children: "Dettaglio errori" }), _jsx("ul", { className: "error-list", children: prog.errors.slice(0, 200).map((e, i) => (_jsxs("li", { children: [_jsx("b", { children: e.name }), ": ", e.error] }, i))) })] }))] })), fatal && _jsx("p", { className: "error", children: fatal })] }));
}
/** All'apertura dell'app, se lo storico è già stato importato, cerca in silenzio le uscite nuove. */
export function GarminAutoSync() {
    const user = useUser();
    const [msg, setMsg] = useState(null);
    const started = useRef(false);
    useEffect(() => {
        if (!garminConfigured || started.current)
            return;
        started.current = true;
        (async () => {
            try {
                const meta = await getGarminMeta(user.uid);
                if (!meta.historyDone)
                    return;
                // non più di una volta ogni 10 minuti
                if (meta.lastSyncAt && Date.now() - meta.lastSyncAt < 10 * 60_000)
                    return;
                const p = await syncGarmin(user.uid, 'new', () => { });
                if (p.imported > 0)
                    setMsg(p.imported === 1 ? '1 uscita nuova da Garmin' : `${p.imported} uscite nuove da Garmin`);
            }
            catch {
                /* silenzioso: si può sempre sincronizzare a mano da Importa */
            }
        })();
    }, [user.uid]);
    if (!msg)
        return null;
    return (_jsxs("div", { className: "garmin-toast", role: "status", children: [_jsx("span", { children: msg }), _jsx(Link, { className: "btn small primary", to: "/", onClick: () => setMsg(null), children: "Vedi" }), _jsx("button", { className: "btn small ghost", onClick: () => setMsg(null), "aria-label": "Chiudi", children: "\u2715" })] }));
}
