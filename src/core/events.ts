export type EventHandler<T = unknown> = (data: T) => void;

export interface EventBus {
  on<T = unknown>(event: string, handler: EventHandler<T>): () => void;
  emit<T = unknown>(event: string, data: T): void;
}

export function createEventBus(): EventBus {
  const listeners = new Map<string, Set<EventHandler>>();

  return {
    on<T = unknown>(event: string, handler: EventHandler<T>) {
      let set = listeners.get(event);
      if (!set) {
        set = new Set();
        listeners.set(event, set);
      }
      set.add(handler as EventHandler);
      return () => set!.delete(handler as EventHandler);
    },
    emit<T = unknown>(event: string, data: T) {
      const set = listeners.get(event);
      if (set) {
        for (const handler of set) {
          handler(data);
        }
      }
    },
  };
}
