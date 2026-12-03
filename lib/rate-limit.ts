type QueueItem<T> = {
  run: () => Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
  attempt: number;
};

let active = false;
const queue: Array<QueueItem<unknown>> = [];

export function throttledRequest<T>(run: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    queue.push({ run, resolve: resolve as (value: unknown) => void, reject, attempt: 0 });
    void drainQueue();
  });
}

async function drainQueue() {
  if (active) {
    return;
  }

  active = true;

  while (queue.length > 0) {
    const item = queue.shift();

    if (!item) {
      continue;
    }

    try {
      item.resolve(await item.run());
    } catch (error) {
      if (isRateLimitError(error) && item.attempt < 4) {
        item.attempt += 1;
        queue.unshift(item);
        await delay(500 * 2 ** item.attempt);
      } else {
        item.reject(error);
      }
    }

    await delay(250);
  }

  active = false;
}

function isRateLimitError(error: unknown) {
  return error instanceof Error && error.message.includes("429");
}

function delay(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
