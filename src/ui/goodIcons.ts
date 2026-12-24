// M10: little cut-paper pictures for the goods bar. Pure: SVG as text.

const ICONS = {
  wood: '<path d="M2 14 16 6l5 4L7 19z" fill="#8a5a30"/><path d="M2 14l5 5 2-4-4-4z" fill="#e2b878"/>',
  stone: '<path d="M3 18 6 8l7-3 7 5 1 8z" fill="#8a8f98"/><path d="M13 5l7 5 1 8h-8z" fill="#5f6470"/>',
  food: '<path d="M12 21V9" stroke="#7d5c16" stroke-width="2"/><path d="M12 3l4 5-4 5-4-5zM6 9l5 3v5l-5-3zM18 9l-5 3v5l5-3z" fill="#c98a14"/>',
  gold: '<path d="M12 3l7 4 2 7-5 6H8l-5-6 2-7z" fill="#dc9f1c"/><path d="M12 7l4 5-4 5-4-5z" fill="#94630f"/>',
  people: '<path d="M12 2l5 4-1 6-4 2-4-2-1-6z" fill="#b8764a"/><path d="M3 22l3-7 6-2 6 2 3 7z" fill="#2f6a73"/>',
  mood: '<path d="M12 21 3 11l2-6 5-1 2 3 2-3 5 1 2 6z" fill="#c23c26"/>',
} as const;
export type IconName = keyof typeof ICONS;
export const icon = (n: IconName): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
