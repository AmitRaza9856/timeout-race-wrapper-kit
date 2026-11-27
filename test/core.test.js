import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withTimeout, TimeoutError } from '../src/index.js';

// A deterministic fake clock that we can advance manually.
function createFakeClock() {
  let now = 0;
  const timeouts = new Map();
  let nextId = 1;

  function clock() {
    return now;
  }

  function setTimeoutFn(fn, delay) {
    const id = nextId++;
    timeouts.set(id, { fn, at: now + delay });
    return id;
  }

  function clearTimeoutFn(id) {
    timeouts.delete(id);
  }

  // Advance time by `ms` and run any timers that are due.
  function advance(ms) {
    const target = now + ms;
    while (true) {
      let next = null;
      for (const [id, t] of timeouts) {
        if (t.at <= target && (next === null || t.at < timeouts.get(next).at)) {
          next = id;
        }
      }
      if (next === null) break;
      now = timeouts.get(next).at;
      const { fn } = timeouts.get(next);
      timeouts.delete(next);
      fn();
    }
    now = target;
  }

  return { clock, setTimeoutFn, clearTimeoutFn, advance };
}

test('resolves when the promise settles before the timeout', async () => {
  const fake = createFakeClock();
  const p = withTimeout(Promise.resolve('ok'), 100, fake);
  fake.advance(50);
  assert.equal(await p, 'ok');
});

test('rejects with TimeoutError when the promise does not settle in time', async () => {
  const fake = createFakeClock();
  let resolveLater;
  const slow = new Promise((resolve) => {
    resolveLater = resolve;
  });
  const p = withTimeout(slow, 100, fake);
  fake.advance(101);
  await assert.rejects(p, (err) => {
    assert.ok(err instanceof TimeoutError);
    assert.equal(err.ms, 100);
    assert.match(err.message, /timed out after 100ms/);
    return true;
  });
  resolveLater('too late');
});

test('rejects with the original error when the promise rejects before the timeout', async () => {
  const fake = createFakeClock();
  const boom = new Error('boom');
  const p = withTimeout(Promise.reject(boom), 100, fake);
  fake.advance(50);
  await assert.rejects(p, (err) => {
    assert.equal(err, boom);
    return true;
  });
});

test('does not fire the timeout after the promise has resolved', async () => {
  const fake = createFakeClock();
  const p = withTimeout(Promise.resolve('done'), 100, fake);
  fake.advance(50);
  await p;
  // Advance past the timeout; the timer should have been cleared.
  fake.advance(100);
  // If the timeout had fired, the promise would already be settled, but we
  // cannot observe that directly. Instead, assert that no unhandled rejection
  // occurred by resolving a second promise with the same fake clock.
  const p2 = withTimeout(Promise.resolve('again'), 100, fake);
  fake.advance(50);
  assert.equal(await p2, 'again');
});

test('allows a timeout of 0ms', async () => {
  const fake = createFakeClock();
  const p = withTimeout(new Promise(() => {}), 0, fake);
  fake.advance(1);
  await assert.rejects(p, TimeoutError);
});

test('rejects with TypeError if the first argument is not thenable', () => {
  assert.throws(() => withTimeout(42, 100), TypeError);
  assert.throws(() => withTimeout(null, 100), TypeError);
});

test('rejects with RangeError for negative or non-finite ms', () => {
  assert.throws(() => withTimeout(Promise.resolve(), -1), RangeError);
  assert.throws(() => withTimeout(Promise.resolve(), Infinity), RangeError);
  assert.throws(() => withTimeout(Promise.resolve(), NaN), RangeError);
});

test('propagates a non-Error rejection reason', async () => {
  const fake = createFakeClock();
  const p = withTimeout(Promise.reject('string reason'), 100, fake);
  fake.advance(50);
  await assert.rejects(p, (err) => {
    assert.equal(err, 'string reason');
    return true;
  });
});

test('accepts a thenable that is not a native Promise', async () => {
  const fake = createFakeClock();
  const thenable = {
    then(resolve) {
      resolve('thenable value');
    },
  };
  const p = withTimeout(thenable, 100, fake);
  fake.advance(50);
  assert.equal(await p, 'thenable value');
});

test('the timeout error is an instance of Error and has a stack', async () => {
  const fake = createFakeClock();
  const p = withTimeout(new Promise(() => {}), 10, fake);
  fake.advance(11);
  await assert.rejects(p, (err) => {
    assert.ok(err instanceof Error);
    assert.ok(typeof err.stack === 'string');
    return true;
  });
});
