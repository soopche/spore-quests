export function sanitizePlayerName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Игрок';
  const cleaned = raw.replace(/[<>]/g, '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 26);
  return cleaned.length > 0 ? cleaned : 'Игрок';
}

export function clampWorldCoord(val: unknown, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(-320, Math.min(320, val));
}
