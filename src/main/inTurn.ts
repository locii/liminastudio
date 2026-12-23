/** Run `fn` on each item one at a time, starting them at least `gapMs` apart.
 *  For background requests to a service that limits how fast it can be asked. */
export async function inTurn<T, R>(items: T[], gapMs: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = []
  for (const [i, item] of items.entries()) {
    const gap = i < items.length - 1 ? new Promise<void>((r) => setTimeout(r, gapMs)) : null
    results.push(await fn(item))
    await gap
  }
  return results
}
