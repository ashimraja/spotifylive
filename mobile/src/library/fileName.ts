/** Best guess for a file without tags: "03 - Artist - Title.mp3" or "Title.mp3". */
export function describeFileName(name: string): { title: string; artist: string } {
  const base = name
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/_/g, ' ')
    .replace(/^\d{1,3}\s*[-.]\s+/, '')
    .trim();
  const split = base.indexOf(' - ');
  if (split > 0 && base.length > split + 3) {
    return { artist: base.slice(0, split).trim(), title: base.slice(split + 3).trim() };
  }
  return { title: base || 'Untitled', artist: 'Unknown artist' };
}
