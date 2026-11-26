export function normalizeWord(value: unknown): string { return String(value || '').toUpperCase().replace(/[^A-Z]/g, ''); }
export function pointsForWord(word: string): number { return Math.max(0, normalizeWord(word).length - 2); }
