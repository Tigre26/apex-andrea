import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { logout } from '../auth';
import { Logo } from '../components/Logo';
export function DeniedPage({ user }) {
    const [copied, setCopied] = useState(false);
    return (_jsxs("div", { className: "center-page", children: [_jsx(Logo, { size: 48 }), _jsx("h1", { children: "Accesso non autorizzato" }), _jsxs("p", { children: ["L'account ", user.email, " non \u00E8 il proprietario di questa app."] }), _jsxs("div", { className: "card setup", children: [_jsxs("p", { children: [_jsx("b", { children: "Primo accesso?" }), " Le regole di sicurezza non conoscono ancora il tuo UID. Dalla cartella del progetto:"] }), _jsxs("pre", { children: ["npm run set-owner -- ", user.uid, '\n', "npx firebase deploy --only firestore:rules"] }), _jsx("button", { className: "btn", onClick: () => {
                            navigator.clipboard.writeText(user.uid);
                            setCopied(true);
                        }, children: copied ? 'UID copiato' : 'Copia UID' }), ' ', _jsx("button", { className: "btn", onClick: () => location.reload(), children: "Riprova" })] }), _jsx("button", { className: "btn ghost", onClick: logout, children: "Esci" })] }));
}
