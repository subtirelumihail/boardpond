import type { Project, Story } from './types';

export function uid(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

/** Normalise any user input into a valid project key: A-Z/0-9, starts with a letter, max 6 chars. */
export function sanitizeKey(input: string): string {
  const cleaned = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const startIdx = cleaned.search(/[A-Z]/);
  if (startIdx < 0) return '';
  return cleaned.slice(startIdx, startIdx + 6);
}

/**
 * Suggest a key from a project name:
 *  "Website" -> "WEB", "Mobile App" -> "MA", "Project Red Team" -> "PRT".
 * Ensures uniqueness against existing keys by appending a digit.
 */
export function suggestKey(name: string, existingKeys: string[] = []): string {
  const words = name
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  let base = '';
  if (words.length >= 2) base = words.map((w) => w[0]).join('');
  else if (words.length === 1) base = words[0].slice(0, 3);
  base = sanitizeKey(base) || 'PRJ';
  if (base.length < 2 && words[0]) base = sanitizeKey(words[0].slice(0, 3)) || 'PRJ';
  base = base.slice(0, 4);

  const taken = new Set(existingKeys.map((k) => k.toUpperCase()));
  if (!taken.has(base)) return base;
  for (let i = 2; i < 100; i++) {
    const candidate = `${base}${i}`;
    if (!taken.has(candidate)) return candidate;
  }
  return base + uid().slice(0, 2).toUpperCase();
}

export function storyKey(project: Pick<Project, 'key'> | undefined, story: Pick<Story, 'number'>): string {
  return `${project?.key ?? '???'}-${story.number}`;
}
