function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, '')
    .trim();
}

function significantWords(value: string): Set<string> {
  return new Set(normalize(value).split(/\s+/).filter((w) => w.length > 2));
}

/**
 * Busca el item existente cuyo título se parece más al que se está escribiendo,
 * por solapamiento de palabras significativas. No bloquea nada, solo avisa.
 */
export function findSimilar<T>(query: string, items: T[], getTitle: (item: T) => string): T | null {
  const queryWords = significantWords(query);
  if (queryWords.size === 0) return null;

  let best: T | null = null;
  let bestScore = 0;

  for (const item of items) {
    const itemWords = significantWords(getTitle(item));
    if (itemWords.size === 0) continue;
    let overlap = 0;
    for (const word of queryWords) {
      if (itemWords.has(word)) overlap += 1;
    }
    const score = overlap / Math.max(queryWords.size, itemWords.size);
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }

  return bestScore >= 0.5 ? best : null;
}
