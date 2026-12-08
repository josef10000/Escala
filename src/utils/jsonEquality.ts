/** JSON object property order does not change the stored data. Array order still matters. */
export function serializeJson(value: unknown): string {
  return JSON.stringify(value, (_key, item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    return Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]));
  }) ?? 'null';
}

export function jsonValuesEqual(left: unknown, right: unknown): boolean {
  if (left === undefined || right === undefined) return left === right;
  return serializeJson(left) === serializeJson(right);
}

export function storedJsonMatches(raw: string | null, value: unknown): boolean {
  if (raw === null) return false;
  try {
    return jsonValuesEqual(JSON.parse(raw), value);
  } catch {
    return false;
  }
}
