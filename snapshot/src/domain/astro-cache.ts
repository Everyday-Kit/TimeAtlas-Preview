const caches: { clear(): void }[] = [];
export function cache<K, T>(limit: number) {
  const m = new Map<K, T>();
  caches.push(m);
  return (key: K, compute: () => T) => {
    const value = m.has(key) ? m.get(key)! : compute();
    m.delete(key);
    m.set(key, value);
    if (m.size > limit) m.delete(m.keys().next().value!);
    return value;
  };
}
export const clear = () => caches.forEach((c) => c.clear());
