// Inserts: images tagged Insert become printed sheets you can slide out of the
// sleeve or case. Consecutive images pair up as the front and back of one
// sheet; a CD's are read as a booklet, a page spread at a time.

export interface InsertSheet { front: string; back: string | null }

export function insertSheets(urls: string[]): InsertSheet[] {
  const out: InsertSheet[] = [];
  for (let i = 0; i < urls.length; i += 2) out.push({ front: urls[i]!, back: urls[i + 1] ?? null });
  return out;
}

/** "Insert 2 of 3" or, for a booklet, "Pages 3–4 of 6". */
export function sheetLabel(index: number, sheets: InsertSheet[], booklet: boolean): string {
  if (!booklet) return sheets.length > 1 ? `Insert ${index + 1} of ${sheets.length}` : 'Insert';
  const pages = sheets.reduce((n, s) => n + (s.back ? 2 : 1), 0);
  const first = index * 2 + 1;
  const last = sheets[index]?.back ? first + 1 : first;
  return first === last ? `Page ${first} of ${pages}` : `Pages ${first}–${last} of ${pages}`;
}
