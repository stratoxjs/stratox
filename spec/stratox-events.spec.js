// @vitest-environment happy-dom
import {
  beforeEach, describe, expect, test,
} from 'vitest';
import { Stratox, html } from '../src/index';
import { countHandlers } from '../src/StratoxHandlers';

// D-044 (V-6 step 2): view.on() handles events through one listener per event type on the
// document, with no inline JavaScript. Same callback and update as bind().

let root;

beforeEach(() => {
  document.body.innerHTML = '<div id="root"></div>';
  root = document.getElementById('root');
});

/**
 * Wait for the timers stratox uses (onload, propagation protection).
 * @return {Promise<void>}
 */
function nextTick() {
  return new Promise((resolve) => { setTimeout(resolve, 0); });
}

/**
 * Render a component into #root and wait for the timers.
 * @param  {function} component
 * @param  {object}   props
 * @return {Promise<Stratox>}
 */
async function mount(component, props) {
  const stratox = new Stratox('#root');
  stratox.view(component, props);
  stratox.execute();
  await nextTick();
  return stratox;
}

describe('view.on()', () => {
  test('returns a data attribute, not inline JavaScript', async () => {
    let attribute;
    await mount(function OnAttribute({ view }) {
      attribute = view.on('click', () => {});
      return '';
    }, {});

    expect(String(attribute)).toMatch(/^data-stratox-click="\d+"$/);
  });

  test('a click calls fn with (props, view, item, event), this the view, and renders again', async () => {
    const received = [];
    let stratoxView;
    await mount(function OnClick({ props, view }) {
      stratoxView = view;
      return html`<button ${view.on('click', function onClick(data, boundView, item, event) {
        received.push([data.n, boundView === view, this === view, item.getName(), event.type]);
        const changed = data;
        changed.n += 1;
      })}>${props.n}</button>`;
    }, { n: 1 });

    root.querySelector('button').click();

    expect(received).toEqual([[1, true, true, 'OnClick#defualt', 'click']]);
    expect(stratoxView.getResponse()).toContain('>2</button>');
    expect(root.querySelector('button').textContent).toBe('2');
  });

  test('a click inside the element counts; only the nearest handler runs', async () => {
    const calls = [];
    await mount(function OnNested({ view }) {
      return html`<div ${view.on('click', () => calls.push('outer'), false)}>
        <button ${view.on('click', () => calls.push('inner'), false)}><b>go</b></button>
      </div>`;
    }, {});

    root.querySelector('b').click();

    expect(calls).toEqual(['inner']);
  });

  test('with update false the data changes but the view does not render again', async () => {
    const stratox = await mount(function OnNoUpdate({ props, view }) {
      return html`<button ${view.on('click', (data) => { const changed = data; changed.n += 1; }, false)}>${props.n}</button>`;
    }, { n: 1 });

    root.querySelector('button').click();

    expect(root.querySelector('button').textContent).toBe('1');
    expect(stratox.getItem().data.n).toBe(2);
  });

  test('the default action is not prevented; the callback can prevent it', async () => {
    const seen = [];
    await mount(function OnDefault({ view }) {
      return html`<a href="#a" ${view.on('click', (data, boundView, item, event) => seen.push(event.defaultPrevented), false)}>a</a>
        <a href="#b" ${view.on('click', (data, boundView, item, event) => event.preventDefault(), false)}>b</a>`;
    }, {});
    const [first, second] = root.querySelectorAll('a');
    const firstEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
    const secondEvent = new MouseEvent('click', { bubbles: true, cancelable: true });

    first.dispatchEvent(firstEvent);
    second.dispatchEvent(secondEvent);

    expect(seen).toEqual([false]);
    expect(firstEvent.defaultPrevented).toBe(false);
    expect(secondEvent.defaultPrevented).toBe(true);
  });

  test('other events work too, also one that does not bubble', async () => {
    const calls = [];
    await mount(function OnOther({ view }) {
      return html`<input ${view.on('input', (data, v, item, event) => calls.push(`input ${event.target.value}`), false)}
        ${view.on('focus', () => calls.push('focus'), false)}>`;
    }, {});
    const input = root.querySelector('input');

    input.dispatchEvent(new FocusEvent('focus'));
    input.value = 'x';
    input.dispatchEvent(new Event('input', { bubbles: true }));

    expect(calls).toEqual(['focus', 'input x']);
  });

  test('works in a partial, whose markup the parent inserts', async () => {
    const calls = [];
    function OnPartialButton({ props, view }) {
      return html`<button ${view.on('click', () => calls.push(props.label), false)}>${props.label}</button>`;
    }
    await mount(function OnPartialParent({ view }) {
      return html`<div>${view.partial(OnPartialButton, { label: 'in partial' })}</div>`;
    }, {});

    root.querySelector('button').click();

    expect(calls).toEqual(['in partial']);
  });

  test('each render replaces the handlers, so they do not pile up (audit stratox F10)', async () => {
    const stratox = await mount(function OnReplace({ props, view }) {
      return html`<button ${view.on('click', () => {}, false)}>${props.n}</button>`;
    }, { n: 1 });
    const afterFirst = countHandlers();
    stratox.getItem().set({ n: 2 }).update();
    stratox.getItem().set({ n: 3 }).update();
    await nextTick();

    expect(countHandlers()).toBe(afterFirst);
  });

  test('an event name has to be plain lowercase letters', () => {
    const view = new Stratox();

    expect(() => view.on('click" onerror="x', () => {})).toThrow(
      'Argument 1 (eventName) has to be an event name in lowercase letters, such as "click"; got "click" onerror="x".',
    );
  });
});

describe('view.on() with several views in one instance (D-064, audit stratox F53)', () => {
  function OnCounter({ props, view }) {
    return html`<button id="${props.id}" ${view.on('click', (data) => {
      const changed = data;
      changed.count += 1;
    })}>${props.count}</button>`;
  }

  /**
   * Two OnCounter views in one instance, rendered into #root
   * @return {Promise<Stratox>}
   */
  async function mountTwo() {
    const stratox = new Stratox('#root', Stratox.createApp());
    stratox.view({ a: OnCounter }, { id: 'a', count: 0 });
    stratox.view({ b: OnCounter }, { id: 'b', count: 0 });
    stratox.execute();
    await nextTick();
    return stratox;
  }

  test('calls back only for the view whose markup holds the handler', async () => {
    await mountTwo();

    root.querySelector('#a').click();

    expect(root.querySelector('#a').textContent).toBe('1');
    expect(root.querySelector('#b').textContent).toBe('0');
  });

  test('calls back once, with that view\'s props and item', async () => {
    const received = [];
    const stratox = new Stratox('#root', Stratox.createApp());
    const component = ({ props, view }) => html`<button id="${props.id}" ${view.on('click', (data, boundView, item) => {
      received.push([data.id, item.getName()]);
    }, false)}>${props.id}</button>`;
    stratox.view({ first: component }, { id: 'one' });
    stratox.view({ second: component }, { id: 'two' });
    stratox.execute();
    await nextTick();

    root.querySelector('#two').click();

    expect(received).toEqual([['two', 'component#second']]);
  });

  test('a component used as a form field gets its own props', async () => {
    const received = [];
    const app = Stratox.createApp();
    app.setComponent('OnStepper', ({ props, view }) => html`<button ${view.on('click', (data) => {
      received.push(data);
    }, false)}>${props.n}</button>`);
    const stratox = new Stratox('#root', app);
    stratox.view(function OnHeading() { return html`<h2>Order</h2>`; }, { title: 'Order' });
    stratox.form('quantity', { type: 'OnStepper', data: { n: 3 } });
    stratox.execute();
    await nextTick();

    root.querySelector('button').click();

    expect(received).toEqual([{ n: 3 }]);
  });

  test('called outside a component, it calls back for every view, as bind() does', async () => {
    const stratox = await mountTwo();
    const names = [];
    const attribute = stratox.on('click', (data, boundView, item) => names.push(item.getName()), false);
    root.insertAdjacentHTML('beforeend', `<span ${attribute}>outside</span>`);

    root.querySelector('span').click();

    expect(names).toEqual(['OnCounter#a', 'OnCounter#b']);
  });
});
