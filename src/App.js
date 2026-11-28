import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { lazy, Suspense } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import { firebaseConfigured } from './firebase';
import { SettingsProvider } from './settings';
import { LoginPage } from './pages/LoginPage';
import { DeniedPage } from './pages/DeniedPage';
import { ActivitiesPage } from './pages/ActivitiesPage';
import { SettingsPage } from './pages/SettingsPage';
import { Logo } from './components/Logo';
import { GarminAutoSync } from './components/GarminSync';
const ActivityPage = lazy(() => import('./pages/ActivityPage').then((m) => ({ default: m.ActivityPage })));
const SegmentsPage = lazy(() => import('./pages/SegmentsPage').then((m) => ({ default: m.SegmentsPage })));
const SegmentPage = lazy(() => import('./pages/SegmentsPage').then((m) => ({ default: m.SegmentPage })));
const SegmentEditorPage = lazy(() => import('./pages/SegmentEditorPage').then((m) => ({ default: m.SegmentEditorPage })));
const AnalysisPage = lazy(() => import('./pages/AnalysisPage').then((m) => ({ default: m.AnalysisPage })));
const ImportPage = lazy(() => import('./pages/ImportPage').then((m) => ({ default: m.ImportPage })));
export function App() {
    const auth = useAuth();
    if (!firebaseConfigured)
        return (_jsxs("div", { className: "center-page", children: [_jsx(Logo, { size: 48 }), _jsx("h1", { children: "Apex" }), _jsx("p", { children: "Manca la configurazione di Firebase." }), _jsxs("p", { className: "muted", children: ["Copia ", _jsx("code", { children: ".env.example" }), " in ", _jsx("code", { children: ".env.local" }), " e inserisci i valori della tua app web Firebase."] })] }));
    if (auth.status === 'loading')
        return (_jsxs("div", { className: "center-page", children: [_jsx(Logo, { size: 48 }), _jsx("div", { className: "spinner" })] }));
    if (auth.status === 'signedOut')
        return _jsx(LoginPage, {});
    if (auth.status === 'denied')
        return _jsx(DeniedPage, { user: auth.user });
    return (_jsx(SettingsProvider, { children: _jsxs("div", { className: "shell", children: [_jsxs("header", { className: "topbar", children: [_jsxs(NavLink, { to: "/", className: "brand", children: [_jsx(Logo, { size: 26 }), _jsx("span", { children: "Apex" })] }), _jsxs("nav", { children: [_jsx(NavLink, { to: "/", end: true, children: "Uscite" }), _jsx(NavLink, { to: "/segmenti", children: "Segmenti" }), _jsx(NavLink, { to: "/analisi", children: "Analisi" }), _jsx(NavLink, { to: "/importa", children: "Importa" }), _jsx(NavLink, { to: "/impostazioni", children: "Impostazioni" })] })] }), _jsx("main", { className: "content", children: _jsx(Suspense, { fallback: _jsx("div", { className: "spinner" }), children: _jsxs(Routes, { children: [_jsx(Route, { path: "/", element: _jsx(ActivitiesPage, {}) }), _jsx(Route, { path: "/uscita/:id", element: _jsx(ActivityPage, {}) }), _jsx(Route, { path: "/uscita/:id/nuovo-segmento", element: _jsx(SegmentEditorPage, {}) }), _jsx(Route, { path: "/segmenti", element: _jsx(SegmentsPage, {}) }), _jsx(Route, { path: "/segmento/:id", element: _jsx(SegmentPage, {}) }), _jsx(Route, { path: "/analisi", element: _jsx(AnalysisPage, {}) }), _jsx(Route, { path: "/importa", element: _jsx(ImportPage, {}) }), _jsx(Route, { path: "/impostazioni", element: _jsx(SettingsPage, {}) }), _jsx(Route, { path: "*", element: _jsx(Navigate, { to: "/", replace: true }) })] }) }) }), _jsx(GarminAutoSync, {})] }) }));
}
