// Tipi di mappa disponibili (mappa dell'uscita e anteprime dell'elenco).
export const MAP_STYLES = [
    {
        id: 'satellite',
        label: 'Satellitare',
        tile: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
        leaflet: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        maxZoom: 19,
        attribution: 'Tiles &copy; Esri',
        credit: '© Esri',
    },
    {
        id: 'mappa',
        label: 'Stradale',
        tile: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
        leaflet: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        credit: '© OpenStreetMap',
    },
    {
        id: 'topo',
        label: 'Topografica',
        tile: (z, x, y) => `https://a.tile.opentopomap.org/${z}/${x}/${y}.png`,
        leaflet: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
        maxZoom: 17,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, &copy; <a href="https://opentopomap.org">OpenTopoMap</a>',
        credit: '© OpenStreetMap, OpenTopoMap',
    },
];
export const DEFAULT_MAP_STYLE = 'satellite';
export const mapStyleDef = (id) => MAP_STYLES.find((m) => m.id === id) ?? MAP_STYLES[0];
const LS_KEY = 'apex.mapStyle';
/** Ultima scelta salvata su questo dispositivo (per mostrarla subito, prima che arrivino le impostazioni). */
export function localMapStyle() {
    try {
        const v = localStorage.getItem(LS_KEY);
        return MAP_STYLES.some((m) => m.id === v) ? v : undefined;
    }
    catch {
        return undefined;
    }
}
export function rememberMapStyle(v) {
    try {
        if (v)
            localStorage.setItem(LS_KEY, v);
    }
    catch {
        /* archiviazione non disponibile */
    }
}
