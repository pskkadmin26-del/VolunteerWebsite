// =====================================================================
//  "Files & links": buttons that open a Google Sheet, Excel file, Drive
//  folder, form... in a new tab. Nothing is embedded in the website.
//  Only https:// links are ever shown (the database refuses others too).
// =====================================================================
import { h, safeUrl } from './ui.js';
import { icon } from './icons.js';

/** The colours an admin can choose (the database allows the same five). */
export const LINK_COLORS = [
  { value: 'teal', label: 'Teal' },
  { value: 'sky', label: 'Sky' },
  { value: 'pink', label: 'Pink' },
  { value: 'yellow', label: 'Yellow' },
  { value: 'lime', label: 'Lime' },
];
const COLOR_NAMES = new Set(LINK_COLORS.map((c) => c.value));

/** What a link opens, worked out from its address: { icon, label }. */
export function linkKind(url) {
  let u;
  try { u = new URL(url); } catch { return { icon: 'link', label: 'Link' }; }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const path = u.pathname.toLowerCase();
  const query = u.search.toLowerCase();
  const on = (name) => host === name || host.endsWith(`.${name}`);

  if (host === 'docs.google.com') {
    if (path.startsWith('/spreadsheets')) return { icon: 'sheet', label: 'Google Sheets' };
    if (path.startsWith('/forms')) return { icon: 'form', label: 'Google Form' };
    if (path.startsWith('/document')) return { icon: 'file', label: 'Google Docs' };
    if (path.startsWith('/presentation')) return { icon: 'file', label: 'Google Slides' };
  }
  if (host === 'forms.gle') return { icon: 'form', label: 'Google Form' };
  if (host === 'drive.google.com') {
    return path.includes('/folders/') ? { icon: 'folder', label: 'Google Drive folder' } : { icon: 'file', label: 'Google Drive' };
  }
  // Microsoft: SharePoint / OneDrive links say what they open (":x:" = Excel, ":f:" = folder...).
  if (on('sharepoint.com') || on('onedrive.live.com') || host === '1drv.ms' || on('office.com') || on('live.com')) {
    if (/\/:x:\/|^\/x\/|\.xlsx?$|\.csv$/.test(path) || /app=excel/.test(query)) return { icon: 'sheet', label: 'Excel' };
    if (/\/:f:\/|^\/f\//.test(path)) return { icon: 'folder', label: 'OneDrive folder' };
    if (on('forms.office.com')) return { icon: 'form', label: 'Microsoft Form' };
    return { icon: 'file', label: on('sharepoint.com') ? 'SharePoint' : 'OneDrive' };
  }
  if (on('forms.office.com')) return { icon: 'form', label: 'Microsoft Form' };
  if (/\.(xlsx?|csv|ods)$/.test(path)) return { icon: 'sheet', label: 'Spreadsheet' };
  if (/\.pdf$/.test(path)) return { icon: 'file', label: 'PDF' };
  if (host === 'youtu.be' || on('youtube.com')) return { icon: 'play', label: 'YouTube' };
  if (host === 'wa.me' || on('whatsapp.com')) return { icon: 'chat', label: 'WhatsApp' };
  if (host === 'dropbox.com' || on('dropbox.com')) return { icon: 'folder', label: 'Dropbox' };
  if (host === 'canva.com' || on('canva.com')) return { icon: 'file', label: 'Canva' };
  return { icon: 'link', label: host || 'Link' };
}

/**
 * A big tappable button for a link. Returns null for anything that is not
 * an https:// address, so a bad link is never shown.
 *   linkButton({ title, url, note, color })
 */
export function linkButton(link, { preview = false } = {}) {
  const safe = safeUrl(link?.url || '');
  if (!safe || !safe.startsWith('https://')) return null;
  const kind = linkKind(safe);
  const color = COLOR_NAMES.has(link.color) ? link.color : 'teal';
  const inner = [
    h('span', { class: 'link-icon', 'aria-hidden': 'true' }, icon(kind.icon, { size: 22 })),
    h('span', { class: 'link-text' },
      h('span', { class: 'link-title' }, link.title || 'Untitled link'),
      h('span', { class: 'link-sub' }, link.note ? link.note : kind.label)),
    h('span', { class: 'link-go', 'aria-hidden': 'true' }, icon('external', { size: 18 })),
  ];
  if (preview) return h('span', { class: `link-btn link-${color}` }, inner);
  return h('a', { class: `link-btn link-${color}`, href: safe, target: '_blank', rel: 'noopener noreferrer' },
    inner, h('span', { class: 'sr-only' }, ` (${kind.label}, opens in new tab)`));
}
