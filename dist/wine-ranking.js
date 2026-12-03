// Same price baseline, trait weighting and missing-value rules as the Cellar Notes catalog.
function traits(wine) {
  return ['kind', 'country', 'grapes']
    .filter((key) => wine[key] && wine[key] !== '미확인' && !(Array.isArray(wine[key]) && !wine[key].length))
    .map(
      (key) => key + '=' + (typeof wine[key] === 'object' ? JSON.stringify(wine[key]) : String(wine[key]))
    );
}

export function value(wine) {
  const price = wine.price;
  const expected =
    price <= 15000
      ? 3.5
      : price <= 28000
        ? 3.5 + ((price - 15000) * 0.5) / 13000
        : Math.min(5, 4 + ((price - 28000) * 0.3) / 7000);
  return wine.rating > 0 && price > 0 ? Math.round(100 + 100 * (Number(wine.rating) - expected)) : null;
}

export function makePreferences(notes, byId) {
  const preferences = new Map();
  for (const entry of notes) {
    const wine = byId.get(entry.wine);
    if (!wine) continue;
    for (const key of traits(wine)) {
      const [sum, count] = preferences.get(key) || [0, 0];
      preferences.set(key, [sum + Number(entry.stars) - 3, count + 1]);
    }
  }
  return preferences;
}

export function recommendation(wine, preferences) {
  const keys = traits(wine);
  const signal = keys.reduce((total, key) => {
    const [sum, count] = preferences.get(key) || [0, 0];
    return total + sum / (count + 3);
  }, 0);
  return (value(wine) ?? 85) + (25 * signal) / Math.max(1, keys.length);
}
