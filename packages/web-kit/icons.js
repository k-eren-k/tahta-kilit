const SVG_NS = 'http://www.w3.org/2000/svg';

const PATHS = {
  overview: ['M4 4h7v7H4z', 'M13 4h7v4h-7z', 'M13 10h7v10h-7z', 'M4 13h7v7H4z'],
  boards: ['M3 5h18v12H3z', 'M8 21h8', 'M12 17v4'],
  teachers: ['M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z', 'M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6', 'M16 4.4a3.5 3.5 0 0 1 0 6.2', 'M18 14.4c2.2.7 3.5 2.7 3.5 5.6'],
  keys: ['M7 14a4 4 0 1 1 3.9-5H21v3h-2.5v2.5H16V12h-5.1A4 4 0 0 1 7 14z'],
  logs: ['M5 5h14', 'M5 10h14', 'M5 15h9', 'M5 20h6'],
  settings: ['M4 7h10', 'M18 7h2', 'M4 17h2', 'M10 17h10', 'M16 4v6', 'M8 14v6'],
};

export function icon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const definition of PATHS[name] || []) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', definition);
    svg.append(path);
  }
  return svg;
}
