import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { login, loginEmulator } from '../auth';
import { Logo } from '../components/Logo';
export function LoginPage() {
    const [err, setErr] = useState(null);
    return (_jsxs("div", { className: "center-page", children: [_jsx(Logo, { size: 64 }), _jsx("h1", { children: "Apex" }), _jsx("p", { className: "muted", children: "Le tue uscite, solo per te." }), _jsx("button", { className: "btn primary big", onClick: () => login().catch((e) => setErr(e.message)), children: "Accedi con Google" }), import.meta.env.VITE_USE_EMULATORS === 'true' && (_jsx("button", { className: "btn ghost", onClick: () => loginEmulator().catch((e) => setErr(e.message)), children: "Accesso di prova (emulatore)" })), err && _jsx("p", { className: "error", children: err })] }));
}
