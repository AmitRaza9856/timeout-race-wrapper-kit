export class TimeoutError extends Error {
  constructor(message, ms) {
    super(message);
    this.name = 'TimeoutError';
    this.ms = ms;
  }
}

export function withTimeout(promise, ms, { clock = Date.now, setTimeoutFn = setTimeout, clearTimeoutFn = clearTimeout } = {}) {
  if (typeof promise?.then !== 'function') {
    throw new TypeError('withTimeout expects a thenable (Promise-like) as the first argument');
  }
  if (!Number.isFinite(ms) || ms < 0) {
    throw new RangeError('ms must be a non-negative finite number');
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const start = clock();
    let timeoutId;

    const onSettle = (fn) => (value) => {
      if (settled) return;
      settled = true;
      clearTimeoutFn(timeoutId);
      fn(value);
    };

    timeoutId = setTimeoutFn(() => {
      if (settled) return;
      settled = true;
      reject(new TimeoutError(`Operation timed out after ${ms}ms`, ms));
    }, ms);

    promise.then(
      onSettle(resolve),
      onSettle(reject)
    );
  });
}
