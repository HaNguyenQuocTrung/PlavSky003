export function migrateLegacyGoals(storage, accountKey) {
  if (!storage || typeof accountKey !== "string" || !accountKey.trim()) return false;
  const scopedKey = `plavsky-goals:${accountKey.trim().toLowerCase()}`;
  try {
    if (storage.getItem(scopedKey) !== null) return false;
    const legacy = storage.getItem("plavsky-goals");
    if (legacy === null) return false;
    const parsed = JSON.parse(legacy);
    if (!Array.isArray(parsed)) return false;
    storage.setItem(scopedKey, JSON.stringify(parsed));
    return true;
  } catch {
    return false;
  }
}
