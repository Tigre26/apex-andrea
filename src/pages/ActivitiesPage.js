import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, } from "react";
import { Link } from "react-router-dom";
import { useUser } from "../auth";
import { ACTIVITIES_CHANGED, allActivities, listActivities } from "../lib/db";
import { matches, searchText } from "../lib/search";
import { dateAt, duration, km, n0, prettyDevice, sportFull, } from "../lib/format";
import { StaticMap } from "../components/StaticMap";
import { Avatar, SportIcon } from "../components/Avatar";
const PAGE = 30;
const RESULTS = 40;
const newestFirst = (a, b) => b.startTime - a.startTime;
/**
 * L'elenco resta in memoria quando si apre un'uscita: tornando indietro si riparte da dove si era,
 * con l'uscita aperta di nuovo nello stesso punto dello schermo.
 */
const feedCache = { items: [], more: true, query: "", results: RESULTS };
// La posizione la gestisco io: il browser, ripristinandola per conto suo, la sbaglierebbe mentre l'elenco si carica.
if ("scrollRestoration" in history)
    history.scrollRestoration = "manual";
/** Da chiamare quando si apre un'uscita dall'elenco. */
function rememberOpened(id, el) {
    feedCache.lastId = id;
    feedCache.lastTop = el.getBoundingClientRect().top;
    feedCache.scrollY = window.scrollY;
}
export function ActivitiesPage() {
    const user = useUser();
    const cached = feedCache.uid === user.uid && feedCache.items.length > 0;
    const [items, setItems] = useState(cached ? feedCache.items : []);
    const [cursor, setCursor] = useState(cached ? feedCache.cursor : undefined);
    const [more, setMore] = useState(cached ? feedCache.more : true);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const shown = useRef(cached ? feedCache.items.length : PAGE);
    // Ricerca: su tutte le uscite (caricate la prima volta che si scrive)
    const [query, setQuery] = useState(cached ? feedCache.query : "");
    const [limit, setLimit] = useState(cached ? feedCache.results : RESULTS);
    const [index, setIndex] = useState(null);
    const searching = query.trim().length > 0;
    useEffect(() => {
        feedCache.query = query;
        feedCache.results = limit;
    }, [query, limit]);
    useEffect(() => {
        if (!searching || index)
            return;
        allActivities(user.uid)
            .then((l) => setIndex(l.sort(newestFirst).map((a) => ({ a, t: searchText(a) }))))
            .catch((e) => setError(e.message));
    }, [searching, index, user.uid]);
    // un'uscita nuova o rinominata: l'indice si rifà alla prossima ricerca
    useEffect(() => {
        const drop = () => setIndex(null);
        window.addEventListener(ACTIVITIES_CHANGED, drop);
        return () => window.removeEventListener(ACTIVITIES_CHANGED, drop);
    }, []);
    const found = searching && index
        ? index.filter((x) => matches(query, x.t)).map((x) => x.a)
        : null;
    useEffect(() => {
        feedCache.uid = user.uid;
        feedCache.items = items;
        feedCache.cursor = cursor;
        feedCache.more = more;
    }, [user.uid, items, cursor, more]);
    // Ritorno dall'uscita: rimetto l'elenco dov'era (prima che si veda la pagina).
    useLayoutEffect(() => {
        if (!cached)
            return;
        const id = feedCache.lastId;
        const el = id
            ? document.querySelector(`[data-act="${CSS.escape(id)}"]`)
            : null;
        if (el && feedCache.lastTop != null) {
            window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - feedCache.lastTop);
        }
        else if (feedCache.scrollY != null) {
            window.scrollTo(0, feedCache.scrollY);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const load = useCallback(async (after) => {
        setLoading(true);
        try {
            // ricaricando dall'inizio teniamo almeno quante uscite erano già visibili
            const size = after ? PAGE : Math.max(PAGE, shown.current);
            const r = await listActivities(user.uid, size, after);
            setItems((old) => {
                const all = after ? [...old, ...r.items] : r.items;
                const byId = new Map(all.map((a) => [a.id, a]));
                const list = [...byId.values()].sort(newestFirst);
                shown.current = list.length;
                return list;
            });
            setCursor(r.last);
            setMore(r.items.length === size);
            setError(null);
        }
        catch (e) {
            setError(e.message);
        }
        finally {
            setLoading(false);
        }
    }, [user.uid]);
    useEffect(() => {
        load();
        const reload = () => load();
        const onVisible = () => document.visibilityState === "visible" && load();
        window.addEventListener(ACTIVITIES_CHANGED, reload);
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            window.removeEventListener(ACTIVITIES_CHANGED, reload);
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, [load]);
    if (!loading && !error && items.length === 0 && !searching)
        return (_jsxs("div", { className: "empty-state", children: [_jsx("h2", { children: "Nessuna uscita" }), _jsx("p", { className: "muted", children: "Collega Garmin o importa i tuoi file FIT dalla pagina Importa." }), _jsx(Link, { className: "btn primary", to: "/importa", children: "Importa uscite" })] }));
    return (_jsxs("div", { className: "feed", children: [_jsxs("div", { className: "feed-search", children: [_jsxs("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", children: [_jsx("circle", { cx: "10.5", cy: "10.5", r: "6.5", fill: "none", stroke: "currentColor", strokeWidth: "2" }), _jsx("path", { d: "M15.5 15.5L21 21", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round" })] }), _jsx("input", { type: "search", value: query, onChange: (e) => {
                            setQuery(e.target.value);
                            setLimit(RESULTS);
                        }, placeholder: "Cerca per titolo o data (es. 12/05/2022)", "aria-label": "Cerca uscite per titolo o data", enterKeyHint: "search" }), query && (_jsx("button", { className: "feed-search-clear", onClick: () => setQuery(""), "aria-label": "Cancella la ricerca", children: "\u00D7" }))] }), error && _jsx("p", { className: "error", children: error }), searching ? (!found ? (_jsx("div", { className: "spinner" })) : (_jsxs(_Fragment, { children: [_jsx("p", { className: "muted feed-found", children: found.length === 0
                            ? "Nessuna uscita trovata."
                            : found.length === 1
                                ? "1 uscita trovata"
                                : `${found.length} uscite trovate` }), _jsx("ul", { className: "feed-list", children: found.slice(0, limit).map((a) => (_jsx("li", { "data-act": a.id, onClickCapture: (e) => rememberOpened(a.id, e.currentTarget), children: _jsx(FeedCard, { a: a, user: user }) }, a.id))) }), found.length > limit && (_jsx("button", { className: "btn wide", onClick: () => setLimit(limit + RESULTS), children: "Mostra altre" }))] }))) : (_jsxs(_Fragment, { children: [_jsx("ul", { className: "feed-list", children: items.map((a) => (_jsx("li", { "data-act": a.id, onClickCapture: (e) => rememberOpened(a.id, e.currentTarget), children: _jsx(FeedCard, { a: a, user: user }) }, a.id))) }), loading && _jsx("div", { className: "spinner" }), more && !loading && items.length > 0 && (_jsx("button", { className: "btn wide", onClick: () => load(cursor), children: "Carica altre" }))] }))] }));
}
export function FeedCard({ a, user }) {
    return (_jsxs(Link, { to: `/uscita/${a.id}`, className: "feed-card", children: [_jsxs("div", { className: "feed-head", children: [_jsx(Avatar, { user: user, size: 48 }), _jsxs("div", { className: "feed-who", children: [_jsx("div", { className: "feed-name", children: user.displayName ?? "Io" }), _jsxs("div", { className: "feed-meta", children: [dateAt(a.startTime, a.tzOffset), a.device ? ` · ${prettyDevice(a.device)}` : ""] }), _jsxs("div", { className: "feed-meta", children: [_jsx(SportIcon, { sport: a.sport }), " ", sportFull(a.sport, a.subSport)] })] })] }), _jsx("h2", { className: "feed-title", children: a.name }), _jsxs("div", { className: "feed-stats", children: [_jsxs("div", { children: [_jsx("span", { children: "Distanza" }), _jsxs("b", { children: [km(a.distance), " km"] })] }), _jsxs("div", { children: [_jsx("span", { children: "Disl." }), _jsxs("b", { children: [n0(a.elevGain), " m"] })] }), _jsxs("div", { children: [_jsx("span", { children: "Tempo" }), _jsx("b", { children: hm(a.movingTime) })] }), a.hasPower && (_jsxs("div", { children: [_jsx("span", { children: "Potenza" }), _jsxs("b", { children: [n0(a.avgPower), " W"] })] }))] }), _jsx(StaticMap, { preview: a.preview })] }));
}
/** "1 h 7 m" come Strava; sotto l'ora "42 m 10 s". */
function hm(sec) {
    if (!Number.isFinite(sec))
        return duration(sec);
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return h > 0 ? `${h} h ${m} m` : `${m} m ${Math.round(sec % 60)} s`;
}
