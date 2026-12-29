// Simkl status metaphors: eye, bookmark, check, pause and thumbs-down.
// Keep a single line style so the icons remain legible in Lampa's themes.
export const SIMKL_STATUS_ICONS = Object.freeze({
  none:
    '<path d="M6 4.5h12v15l-6-3.4-6 3.4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
    '<path d="M12 8v6m-3-3h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  watching:
    '<path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
    '<circle cx="12" cy="12" r="2.8" fill="none" stroke="currentColor" stroke-width="2"/>',
  plantowatch:
    '<rect x="3.6" y="4.6" width="16.8" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
    '<path d="M3.8 9.1h16.4M8 2.8v3.6m8-3.6v3.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
    '<circle cx="16.6" cy="16.2" r="4.2" fill="none" stroke="currentColor" stroke-width="1.7"/>' +
    '<path d="M16.6 13.9v2.5l1.6 1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  completed:
    '<circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="2"/>' +
    '<path d="m7.3 12.2 3.1 3.1 6.4-6.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  hold:
    '<circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M9.2 8.2v7.6m5.6-7.6v7.6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  dropped:
    '<path d="M17 14V2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20v12h-5.2a2 2 0 0 0-2 1.8c-.12 1.3-.4 2.55-.8 3.7-.3.8-1.3 1-1.8.4Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  remove:
    '<path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  back:
    '<path d="M19 12H5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="m12 19-7-7 7-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  loading:
    '<circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M12 7v5l3.2 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  disconnected:
    '<path d="M8.5 17.5H18a3.5 3.5 0 0 0 .5-7 6.2 6.2 0 0 0-11.9-1.4A4.3 4.3 0 0 0 8.5 17.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
    '<path d="m9 9 6 6m0-6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  error:
    '<path d="M12 3.2 22 20.5H2L12 3.2Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
    '<path d="M12 9v5m0 3h.01" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
});

export function simklStatusSvg(name) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    (SIMKL_STATUS_ICONS[name] || SIMKL_STATUS_ICONS.none) +
    '</svg>';
}
