const SVG_NS = 'http://www.w3.org/2000/svg';

const BODY = 'M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2z';
const MONITOR = 'M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z';
const EYE = 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z';
const STAR = 'M12 3.4l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.8l-5.2 2.8 1-5.9L3.5 9.6l5.9-.8z';

const PATHS = {
  overview: { d: ['M5 4h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z', 'M15 4h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z', 'M5 14h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1z', 'M15 14h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1z'] },
  boards: { d: [MONITOR, 'M8 21h8', 'M12 17v4'] },
  teachers: { d: ['M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z', 'M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6', 'M16 4.4a3.5 3.5 0 0 1 0 6.2', 'M18 14.4c2.2.7 3.5 2.7 3.5 5.6'] },
  keys: { d: ['M7 14a4 4 0 1 1 3.9-5H21v3h-2.5v2.5H16V12h-5.1A4 4 0 0 1 7 14z'] },
  logs: { d: ['M5 5h14', 'M5 10h14', 'M5 15h9', 'M5 20h6'] },
  settings: { d: ['M4 7h10', 'M18 7h2', 'M4 17h2', 'M10 17h10', 'M16 4v6', 'M8 14v6'] },
  account: { d: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 21c0-4 3.6-7 8-7s8 3 8 7'] },
  plus: { d: ['M12 5v14', 'M5 12h14'] },
  minus: { d: ['M5 12h14'] },
  lock: { d: [BODY, 'M8 11V8a4 4 0 0 1 8 0v3'] },
  unlock: { d: [BODY, 'M8 11V8a4 4 0 0 1 7.6-1.7'] },
  clock: { d: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 7v5l3 2'] },
  search: { d: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M20 20l-4-4'] },
  close: { d: ['M6 6l12 12', 'M18 6L6 18'] },
  check: { d: ['M5 12.5l4.5 4.5L19 7.5'] },
  usb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v14"/><path d="M19 13V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="14" width="6" height="7" rx="1.5"/></svg>',
  chevron: { d: ['M9 6l6 6-6 6'] },
  star: { d: [STAR] },
  starFill: { d: [STAR], fill: true },
  more: { d: ['M12 7.4a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4z', 'M12 13.7a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4z', 'M12 20a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4z'], fill: true },
  eye: { d: [EYE, 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'] },
  eyeOff: { d: [EYE, 'M4 4l16 16'] },
  alert: { d: ['M12 3.6l9.4 16.4H2.6z', 'M12 10v4', 'M12 17.3h.01'] },
  offline: { d: ['M2 8.8a15 15 0 0 1 20 0', 'M5 12.5a10 10 0 0 1 14 0', 'M8.5 16a5 5 0 0 1 7 0', 'M12 19.5h.01', 'M3 3l18 18'] },
  logout: { d: ['M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3', 'M16 8l4 4-4 4', 'M20 12H9'] },
  key: { d: ['M8 15a4 4 0 1 1 3.9-5H21v3h-2.5v2.5H16V13h-4.1A4 4 0 0 1 8 15z'] },
  refresh: { d: ['M20 11a8 8 0 1 0-2.3 5.7', 'M20 4v7h-7'] },
  copy: { d: ['M9 8h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z', 'M5 16V5a1 1 0 0 1 1-1h10'] },
  trash: { d: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13'] },
  edit: { d: ['M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19z'] },
  power: { d: ['M12 3v8', 'M7 6.5a8 8 0 1 0 10 0'] },
  qr: { d: ['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h2v2h-2z', 'M18 14h2v6h-4', 'M14 18v2'] },
  download: { d: ['M12 4v11', 'M7 11l5 5 5-5', 'M5 20h14'] },
  share: { d: ['M12 15V3', 'M8 7l4-4 4 4', 'M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7'] },
};

export function icon(name) {
  const definition = PATHS[name] || { d: [] };
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', definition.fill ? 'currentColor' : 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', definition.fill ? '1.4' : '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const path of definition.d) {
    const element = document.createElementNS(SVG_NS, 'path');
    element.setAttribute('d', path);
    svg.append(element);
  }
  return svg;
}
