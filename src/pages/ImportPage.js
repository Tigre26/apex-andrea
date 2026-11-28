import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useUser } from '../auth';
import { runImport } from '../lib/importer';
import { GarminSyncCard } from '../components/GarminSync';
export function ImportPage() {
    const user = useUser();
    const [prog, setProg] = useState(null);
    const [running, setRunning] = useState(false);
    const [over, setOver] = useState(false);
    const [fatal, setFatal] = useState(null);
    const abortRef = useRef(null);
    const inputRef = useRef(null);
    async function start(files) {
        if (!files.length || running)
            return;
        setRunning(true);
        setFatal(null);
        const ac = new AbortController();
        abortRef.current = ac;
        try {
            await runImport(user.uid, files, setProg, ac.signal);
        }
        catch (e) {
            setFatal(e.message);
        }
        finally {
            setRunning(false);
        }
    }
    const pct = prog && prog.found ? Math.round((prog.processed / prog.found) * 100) : 0;
    return (_jsxs("div", { className: "import-page", children: [_jsx("h1", { children: "Importa uscite" }), _jsx(GarminSyncCard, {}), _jsxs("div", { className: 'dropzone' + (over ? ' over' : '') + (running ? ' busy' : ''), onDragOver: (e) => {
                    e.preventDefault();
                    setOver(true);
                }, onDragLeave: () => setOver(false), onDrop: (e) => {
                    e.preventDefault();
                    setOver(false);
                    start(Array.from(e.dataTransfer.files));
                }, onClick: () => !running && inputRef.current?.click(), children: [_jsx("input", { ref: inputRef, type: "file", multiple: true, accept: ".fit,.FIT,.zip,.gz,application/zip,application/octet-stream", hidden: true, onChange: (e) => {
                            start(Array.from(e.target.files ?? []));
                            e.target.value = '';
                        } }), _jsx("div", { className: "dropzone-title", children: running ? 'Importazione in corso…' : 'Trascina qui i file o tocca per sceglierli' }), _jsxs("div", { className: "muted", children: ["File ", _jsx("b", { children: ".fit" }), " o ", _jsx("b", { children: ".fit.gz" }), ", oppure lo ", _jsx("b", { children: "ZIP intero" }), " dell'export di Garmin Connect o di Strava. I doppioni vengono saltati."] })] }), prog && (_jsxs("div", { className: "card import-progress", children: [prog.phase === 'scan' && _jsxs("p", { children: ["Lettura degli archivi\u2026 ", prog.current && _jsx("span", { className: "muted", children: prog.current })] }), prog.phase !== 'scan' && (_jsxs(_Fragment, { children: [_jsx("div", { className: "progress", children: _jsx("div", { style: { width: `${pct}%` } }) }), _jsxs("p", { children: [prog.processed, " di ", prog.found, " file ", prog.current && _jsxs("span", { className: "muted", children: ["\u00B7 ", prog.current] })] })] })), _jsxs("ul", { className: "import-counts", children: [_jsxs("li", { children: [_jsx("b", { children: prog.imported }), " importate"] }), _jsxs("li", { children: [_jsx("b", { children: prog.duplicates }), " gi\u00E0 presenti"] }), _jsxs("li", { children: [_jsx("b", { children: prog.skipped }), " non attivit\u00E0"] }), prog.unsupported > 0 && (_jsxs("li", { title: "Per ora sono supportati solo i file FIT", children: [_jsx("b", { children: prog.unsupported }), " GPX/TCX ignorati"] })), _jsxs("li", { className: prog.errors.length ? 'error' : '', children: [_jsx("b", { children: prog.errors.length }), " errori"] })] }), running && (_jsx("button", { className: "btn ghost small", onClick: () => abortRef.current?.abort(), children: "Interrompi" })), prog.phase === 'done' && (_jsxs("p", { children: ["Fatto. ", _jsx(Link, { to: "/", children: "Vai alle uscite" })] })), prog.errors.length > 0 && (_jsxs("details", { children: [_jsx("summary", { children: "Dettaglio errori" }), _jsx("ul", { className: "error-list", children: prog.errors.slice(0, 200).map((e, i) => (_jsxs("li", { children: [_jsx("b", { children: e.name }), ": ", e.error] }, i))) })] }))] })), fatal && _jsx("p", { className: "error", children: fatal }), _jsxs("div", { className: "card help", children: [_jsx("h3", { children: "Dove trovo i file" }), _jsxs("ul", { children: [_jsxs("li", { children: [_jsx("b", { children: "Garmin Connect" }), ": Account \u2192 Gestione dati \u2192 Esporta i tuoi dati. Arriva per email uno ZIP: trascinalo qui cos\u00EC com'\u00E8."] }), _jsxs("li", { children: [_jsx("b", { children: "Strava" }), ": Impostazioni \u2192 Il mio account \u2192 Scarica o elimina il tuo account \u2192 Richiedi archivio. Anche i nomi delle uscite vengono importati."] }), _jsxs("li", { children: [_jsx("b", { children: "Singola uscita" }), ": collega il Garmin al PC e prendi i file in ", _jsx("code", { children: "Garmin/Activity" }), "."] })] })] })] }));
}
