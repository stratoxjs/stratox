import {
  afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi,
} from 'vitest';
import {
  Stratox, html,
} from '../src/index';

// Roadmap 2.12: components loaded with a dynamic import from the "directory" config
// (fixtures in spec/fixtures/). execute() returns the output string, not a promise, so the
// tests wrap its callback in one, with a timeout, or wait with ready() (V-2).
// A loaded component stays registered globally under its view key (audit stratox F1),
// so every test uses its own key ("File#key") to make the import happen.

let directory;

/**
 * Run execute() and resolve when its callback has run `times` times, with every response.
 * @param  {Stratox} stratox
 * @param  {number}  times
 * @return {Promise<string[]>}
 */
function executeUntil(stratox, times = 1) {
  return new Promise((resolve, reject) => {
    const responses = [];
    const timer = setTimeout(() => reject(new Error(`callback ran ${responses.length} of ${times} times`)), 1000);
    stratox.execute(() => {
      responses.push(stratox.getResponse());
      if (responses.length === times) {
        clearTimeout(timer);
        resolve(responses);
      }
    });
  });
}

/**
 * Run execute(), wait, and collect callback responses, logged errors and unhandled rejections.
 * For views whose callback never runs.
 * @param  {Stratox} stratox
 * @return {Promise<{ returned: string, responses: string[], logged: Error[], unhandled: Error[] }>}
 */
async function executeAndWait(stratox) {
  const responses = [];
  const unhandled = [];
  const record = (error) => unhandled.push(error);
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  process.on('unhandledRejection', record);
  try {
    const returned = stratox.execute(() => responses.push(stratox.getResponse()));
    await new Promise((resolve) => { setTimeout(resolve, 100); });
    const logged = error.mock.calls.map((args) => args[0]);
    return {
      returned, responses, logged, unhandled,
    };
  } finally {
    process.off('unhandledRejection', record);
    error.mockRestore();
  }
}

/**
 * Wait a few milliseconds, so a new Stratox instance gets a new cache timestamp.
 * @return {Promise<void>}
 */
function nextMillisecond() {
  return new Promise((resolve) => { setTimeout(resolve, 5); });
}

beforeAll(() => {
  directory = Stratox.getConfigs('directory');
  Stratox.setConfigs({ directory: '/spec/fixtures/' });
});

afterAll(() => {
  Stratox.setConfigs({ directory, cache: false });
});

describe('one async component', () => {
  test('execute returns an empty string, and the callback gets the output once the module has loaded', async () => {
    const stratox = new Stratox();
    stratox.view('AsyncFirst#one', { text: 'a' });

    const pending = executeUntil(stratox);
    expect(stratox.getResponse()).toBe('');

    expect(await pending).toEqual(['<first>a</first>']);
  });

  test('a sync component next to it also waits for the import', async () => {
    function SyncNextToAsync() { return html`<sync></sync>`; }
    const stratox = new Stratox();
    stratox.view(SyncNextToAsync, {});
    stratox.view('AsyncSecond#mixed', { text: 'b' });

    const pending = executeUntil(stratox);
    expect(stratox.getResponse()).toBe('');

    expect(await pending).toEqual(['<sync></sync><second>b</second>']);
  });

  test('once loaded, the component stays registered: a new instance renders it at once', async () => {
    const first = new Stratox();
    first.view('AsyncSecond#registered', { text: 'first' });
    await executeUntil(first);

    const second = new Stratox();
    second.view('AsyncSecond#registered', { text: 'second' });

    expect(second.execute()).toBe('<second>second</second>');
  });

  test('a module with two exports renders the last export', async () => {
    const stratox = new Stratox();
    stratox.view('AsyncTwoExports#last', {});

    expect(await executeUntil(stratox)).toEqual(['second export']);
  });
});

describe('two async components in one view (audit stratox F43, fixed)', () => {
  test('the callback runs once, after both modules have loaded, with both outputs in view order', async () => {
    const stratox = new Stratox();
    stratox.view('AsyncFirst#pair', { text: '1' });
    stratox.view('AsyncSecond#pair', { text: '2' });

    const { returned, responses, logged } = await executeAndWait(stratox);

    expect(returned).toBe('');
    expect(responses).toEqual(['<first>1</first><second>2</second>']);
    expect(logged).toEqual([]);
  });

  test('done runs with "load" once', async () => {
    const kinds = [];
    const stratox = new Stratox();
    stratox.view('AsyncFirst#done', { text: '1' });
    stratox.view('AsyncSecond#done', { text: '2' });
    stratox.done((field, observer, kind) => kinds.push(kind));

    await executeUntil(stratox);
    await nextMillisecond();

    expect(kinds).toEqual(['load']);
  });

  test('after both have loaded, an update renders both again', async () => {
    const stratox = new Stratox();
    stratox.view('AsyncFirst#update', { text: '1' });
    const second = stratox.view('AsyncSecond#update', { text: '2' });
    await executeUntil(stratox);

    second.set({ text: 'changed' }).update();

    expect(stratox.getResponse()).toBe('<first>1</first><second>changed</second>');
  });
});

describe('a registered and an async component in one view', () => {
  // A component found by its file name ("MixSync" for "MixSync#key") is registered at once;
  // the view still renders only after the module has loaded, whatever the order (audit stratox F43, fixed).
  beforeAll(() => {
    Stratox.setComponent('MixSync', ({ props }) => html`<sync>${props.text}</sync>`);
  });

  test('registered first: the callback runs only after the module has loaded (guard, roadmap 4.3)', async () => {
    const stratox = new Stratox();
    stratox.view('MixSync#last', { text: '2' });
    stratox.view('AsyncFirst#last', { text: '1' });

    const { returned, responses } = await executeAndWait(stratox);

    expect(returned).toBe('');
    expect(responses).toEqual(['<sync>2</sync><first>1</first>']);
  });

  test('registered last: the callback also runs only after the module has loaded (audit stratox F43, fixed)', async () => {
    const stratox = new Stratox();
    stratox.view('AsyncFirst#first', { text: '1' });
    stratox.view('MixSync#first', { text: '2' });

    const { returned, responses, logged } = await executeAndWait(stratox);

    expect(returned).toBe('');
    expect(responses).toEqual(['<first>1</first><sync>2</sync>']);
    expect(logged).toEqual([]);
  });
});

describe('errors (audit stratox F3, fixed)', () => {
  test('a component that throws renders nothing, the callback never runs and the error is logged, not left unhandled', async () => {
    const stratox = new Stratox();
    stratox.view('AsyncThrows#throws', {});

    const {
      returned, responses, logged, unhandled,
    } = await executeAndWait(stratox);

    expect(returned).toBe('');
    expect(responses).toEqual([]);
    expect(logged.map((error) => error.message)).toEqual(['AsyncThrows failed']);
    expect(unhandled).toEqual([]);
  });

  test('a missing module: the callback never runs and the import error is logged, not left unhandled', async () => {
    const stratox = new Stratox();
    stratox.view('AsyncMissing#missing', {});

    const { responses, logged, unhandled } = await executeAndWait(stratox);

    expect(responses).toEqual([]);
    expect(logged).toHaveLength(1);
    expect(logged[0].message).toContain('/spec/fixtures/AsyncMissing.js?v=');
    expect(unhandled).toEqual([]);
  });
});

describe('cache (audit stratox F17)', () => {
  test('with cache false, a new key in a later view of the same app does not import the module again (audit stratox F17, fixed in part, D-042)', async () => {
    const first = new Stratox();
    first.view('AsyncFirst#cacheA', { text: 'a' });
    await executeUntil(first);
    const loads = globalThis.asyncFirstLoads;
    await nextMillisecond();

    const second = new Stratox();
    second.view('AsyncFirst#cacheB', { text: 'b' });
    await executeUntil(second);

    expect(globalThis.asyncFirstLoads).toBe(loads);
  });

  test('with cache false, another app imports the module again as a new module instance (audit stratox F17)', async () => {
    const first = new Stratox();
    first.view('AsyncFirst#cacheOtherA', { text: 'a' });
    await executeUntil(first);
    const loads = globalThis.asyncFirstLoads;
    await nextMillisecond();

    const second = new Stratox(null, Stratox.createApp({ directory: '/spec/fixtures/', cache: false }));
    second.view('AsyncFirst#cacheOtherB', { text: 'b' });
    await executeUntil(second);

    expect(globalThis.asyncFirstLoads).toBe(loads + 1);
  });

  test('with cache true, the module is imported once', async () => {
    Stratox.setConfigs({ cache: true });
    try {
      const first = new Stratox();
      first.view('AsyncFirst#cachedA', { text: 'a' });
      await executeUntil(first);
      const loads = globalThis.asyncFirstLoads;
      await nextMillisecond();

      const second = new Stratox();
      second.view('AsyncFirst#cachedB', { text: 'b' });
      await executeUntil(second);

      expect(globalThis.asyncFirstLoads).toBe(loads);
    } finally {
      Stratox.setConfigs({ cache: false });
    }
  });
});

describe('ready() (V-2)', () => {
  // A component error is also logged (audit stratox F3, fixed); keep the test output clean
  let consoleError;
  beforeEach(() => {
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    consoleError.mockRestore();
  });

  test('resolves once an async component has rendered', async () => {
    const stratox = new Stratox();
    stratox.view('AsyncFirst#ready', { text: 'r' });
    stratox.execute();
    expect(stratox.getResponse()).toBe('');

    await stratox.ready();

    expect(stratox.getResponse()).toBe('<first>r</first>');
  });

  test('with two async components, resolves once both have rendered', async () => {
    const stratox = new Stratox();
    stratox.view('AsyncFirst#readyPair', { text: '1' });
    stratox.view('AsyncSecond#readyPair', { text: '2' });
    stratox.execute();

    await stratox.ready();

    expect(stratox.getResponse()).toBe('<first>1</first><second>2</second>');
  });

  test('resolves at once for a view without async components, and before execute', async () => {
    function ReadySync() { return 'sync'; }
    const stratox = new Stratox();
    await expect(stratox.ready()).resolves.toBeUndefined();
    stratox.view(ReadySync, {});
    stratox.execute();

    await expect(stratox.ready()).resolves.toBeUndefined();
    expect(stratox.getResponse()).toBe('sync');
  });

  test('rejects with the error of an async component, which then is no unhandled rejection', async () => {
    const errors = [];
    const record = (error) => errors.push(error);
    process.on('unhandledRejection', record);
    try {
      const stratox = new Stratox();
      stratox.view('AsyncThrows#ready', {});
      stratox.execute();

      await expect(stratox.ready()).rejects.toThrow('AsyncThrows failed');
      await nextMillisecond();
    } finally {
      process.off('unhandledRejection', record);
    }

    expect(errors).toEqual([]);
  });

  test('rejects when a module cannot be imported', async () => {
    const stratox = new Stratox();
    stratox.view('AsyncMissing#ready', {});
    stratox.execute();

    await expect(stratox.ready()).rejects.toThrow('/spec/fixtures/AsyncMissing.js?v=');
  });

  test('rejects with the error of a sync component', async () => {
    function ReadyThrows() { throw new Error('ReadyThrows failed'); }
    const stratox = new Stratox();
    stratox.view(ReadyThrows, {});
    stratox.execute();

    await expect(stratox.ready()).rejects.toThrow('ReadyThrows failed');
  });

  test('the error that rejects ready() is also logged once (audit stratox F3, fixed)', async () => {
    const stratox = new Stratox();
    stratox.view('AsyncThrows#readyLogged', {});
    stratox.execute();

    await expect(stratox.ready()).rejects.toThrow('AsyncThrows failed');
    expect(consoleError.mock.calls.map((args) => args[0].message)).toEqual(['AsyncThrows failed']);
  });
});
