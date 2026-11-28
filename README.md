# timeout-race-wrapper-kit

Wraps a promise so that it rejects with a `TimeoutError` if it does not settle within a specified duration.

## Usage

```js
import { withTimeout, TimeoutError } from 'timeout-race-wrapper-kit';

try {
  const result = await withTimeout(fetch('https://example.com/data'), 5000);
} catch (err) {
  if (err instanceof TimeoutError) {
    console.error('request timed out after', err.ms, 'ms');
  } else {
    throw err;
  }
}
```

If the promise does not settle within 5000 ms, it rejects with a `TimeoutError` whose `ms` property is `5000`.

## Why this library exists

`Promise.race` is the usual way to add a timeout, but it has two problems: it does not cancel the original promise (which may keep running), and it produces a generic error that is hard to distinguish from a genuine failure. This library wraps the promise and rejects with a dedicated `TimeoutError` so callers can catch timeouts specifically. It does not attempt to cancel the underlying operation — JavaScript promises are not cancellable, and pretending otherwise would be misleading. The trade-off is that the original promise may still settle later; callers who need cancellation must use an `AbortController` on the underlying API.

## Edge cases

- The timeout is measured from the moment `withTimeout` is called, not from when the promise starts executing.
- A timeout of `0` ms is allowed and will reject on the next timer tick if the promise has not already settled.
- The first argument must be a thenable (has a `.then` method); otherwise a `TypeError` is thrown synchronously.
- The `ms` argument must be a non-negative finite number; otherwise a `RangeError` is thrown synchronously.

For deterministic testing, `withTimeout` accepts an optional third argument with `clock`, `setTimeoutFn`, and `clearTimeoutFn` overrides. The default uses the global `Date.now` and `setTimeout`/`clearTimeout`.
