import "server-only";

type Listener = () => void;

// Route Handlers et Server Actions peuvent être compilés dans des modules distincts.
const runtime = globalThis as typeof globalThis & {
  santaItemListeners?: Map<string, Set<Listener>>;
};
const listeners = (runtime.santaItemListeners ??= new Map<string, Set<Listener>>());

export function subscribeToItemChanges(ownerId: string, listener: Listener) {
  const subscribers = listeners.get(ownerId) ?? new Set<Listener>();
  subscribers.add(listener);
  listeners.set(ownerId, subscribers);

  return () => {
    if (subscribers.delete(listener) && subscribers.size === 0) listeners.delete(ownerId);
  };
}

export function notifyItemChanged(ownerId: string) {
  listeners.get(ownerId)?.forEach((listener) => listener());
}
