/** Colore della pendenza (%), dalla discesa al muro. */
export function gradeColor(g) {
    if (!Number.isFinite(g))
        return '#5b6472';
    if (g < -8)
        return '#3b6fb6';
    if (g < -3)
        return '#5f8fd0';
    if (g < 1)
        return '#6b7584';
    if (g < 3)
        return '#4caf50';
    if (g < 5)
        return '#c0ca33';
    if (g < 7)
        return '#fbc02d';
    if (g < 9)
        return '#fb8c00';
    if (g < 12)
        return '#e53935';
    if (g < 15)
        return '#b71c1c';
    return '#6a1b9a';
}
export const GRADE_LEGEND = [
    { label: '< -3%', color: '#5f8fd0' },
    { label: '±1%', color: '#6b7584' },
    { label: '1–3', color: '#4caf50' },
    { label: '3–5', color: '#c0ca33' },
    { label: '5–7', color: '#fbc02d' },
    { label: '7–9', color: '#fb8c00' },
    { label: '9–12', color: '#e53935' },
    { label: '12–15', color: '#b71c1c' },
    { label: '> 15', color: '#6a1b9a' },
];
