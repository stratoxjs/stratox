// @vitest-environment happy-dom
import {
  afterAll, beforeAll, describe, expect, test, vi,
} from 'vitest';
import {
  Stratox, StratoxApp, StratoxContainer, StratoxTemplate, html,
} from '../src/index';

// V-7 (D-042): an app owns the configs, the component registry and the services, so
// several islands on one static page do not share them. Without an app a view uses the
// default app, Stratox.app, which the static API works on.

/**
 * Wait for the timers stratox uses (onload, propagation protection).
 * @return {Promise<void>}
 */
function nextTick() {
  return new Promise((resolve) => { setTimeout(resolve, 0); });
}

describe('the default app', () => {
  test('is a StratoxApp, and a view without an app uses it', () => {
    const view = new Stratox();

    expect(Stratox.app).toBeInstanceOf(StratoxApp);
    expect(view.getApp()).toBe(Stratox.app);
  });

  test('the static API works on it', () => {
    function DefaultAppCard({ props }) { return html`<card>${props.n}</card>`; }
    Stratox.setComponent('DefaultAppCard', DefaultAppCard);

    expect(Stratox.app.getComponent('DefaultAppCard')).toBe(DefaultAppCard);
    expect(Stratox.getConfigs()).toBe(Stratox.app.getConfigs());
    expect(new Stratox().container()).toBe(Stratox.app.container());
  });

  test('cannot be replaced', () => {
    const app = Stratox.app;

    expect(() => { Stratox.app = Stratox.createApp(); }).toThrow(TypeError);
    expect(Stratox.app).toBe(app);
  });
});

describe('two apps on one page', () => {
  test('a component name means each app\'s own component', () => {
    const shop = Stratox.createApp();
    const blog = Stratox.createApp();
    shop.setComponent('Card', ({ props }) => html`<shop>${props.n}</shop>`);
    blog.setComponent('Card', ({ props }) => html`<blog>${props.n}</blog>`);

    const inShop = new Stratox(null, shop);
    inShop.view('Card', { n: 1 });
    const inBlog = new Stratox(null, blog);
    inBlog.view('Card', { n: 2 });

    expect(inShop.execute()).toBe('<shop>1</shop>');
    expect(inBlog.execute()).toBe('<blog>2</blog>');
    expect(Stratox.app.getComponent('Card')).toBeNull();
  });

  test('a component function rendered in one app is not registered in another', () => {
    const app = Stratox.createApp();
    function OnlyInApp({ props }) { return `only ${props.n}`; }
    const view = new Stratox(null, app);
    view.view(OnlyInApp, { n: 1 });

    expect(view.execute()).toBe('only 1');
    expect(app.getComponent('OnlyInApp#defualt')).toBe(OnlyInApp);
    expect(Stratox.app.getComponent('OnlyInApp#defualt')).toBeNull();
  });

  test('configs are each app\'s own: one app has the form builder on, the other not', () => {
    const forms = Stratox.createApp({ handlers: { fields: StratoxTemplate } });
    const plain = Stratox.createApp();

    const withFields = new Stratox(null, forms);
    withFields.form('email');

    expect(withFields.execute()).toContain('name="email"');
    expect(forms.getConfigs('handlers').fields).toBe(StratoxTemplate);
    expect(plain.getConfigs('handlers').fields).toBeNull();
    expect(Stratox.getConfigs('handlers').fields).toBeNull();
  });

  test('setConfigs on an app merges handlers one level deep, like the static one (audit stratox F12)', () => {
    const app = Stratox.createApp();
    const { helper } = app.getConfigs('handlers');
    app.setConfigs({ handlers: { fields: StratoxTemplate } });

    expect(app.getConfigs('handlers')).toEqual({ fields: StratoxTemplate, helper });
  });

  test('services are each app\'s own', () => {
    const app = Stratox.createApp();
    app.container().set('greeting', 'from app');
    let received;
    function ReadsService({ services }) { received = services; return ''; }
    const view = new Stratox(null, app);
    view.view(ReadsService, {});
    view.execute();

    expect(received).toBe(app.container());
    expect(received).toBeInstanceOf(StratoxContainer);
    expect(view.container().get('greeting')).toBe('from app');
    expect(Stratox.app.container().has('greeting')).toBe(false);
  });

  test('a partial inside a view renders in the view\'s app', () => {
    const app = Stratox.createApp();
    app.setComponent('Inner', ({ props }) => html`<i>${props.text}</i>`);
    function Outer({ props, view }) { return html`<p>${view.partial('Inner', props)}</p>`; }
    const view = new Stratox(null, app);
    view.view(Outer, { text: 'x' });

    expect(view.execute()).toBe('<p><i>x</i></p>');
  });

  test('withComponent and getComponent on a view use the view\'s app', () => {
    const app = Stratox.createApp();
    const view = new Stratox(null, app);
    function ViaView() { return 'via view'; }
    view.withComponent('ViaView', ViaView);

    expect(view.getComponent('ViaView')).toBe(ViaView);
    expect(app.getComponent('ViaView')).toBe(ViaView);
    expect(Stratox.app.getComponent('ViaView')).toBeNull();
  });

  test('IDs count the renders of each app on its own', () => {
    const first = new Stratox(null, Stratox.createApp());
    first.view(() => '', {});
    first.execute();
    const second = new Stratox(null, Stratox.createApp());
    second.view(() => '', {});
    second.execute();

    expect(first.getID('x')).toBe(second.getID('x'));
  });

  test('two islands on a page, each with its own app, render and update on their own', async () => {
    document.body.innerHTML = '<div id="left"></div><div id="right"></div>';
    const left = Stratox.createApp();
    const right = Stratox.createApp();
    left.setComponent('Count', ({ props }) => html`<b>left ${props.n}</b>`);
    right.setComponent('Count', ({ props }) => html`<b>right ${props.n}</b>`);
    const leftView = new Stratox('#left', left);
    const leftItem = leftView.view('Count', { n: 1 });
    const rightView = new Stratox('#right', right);
    rightView.view('Count', { n: 1 });
    leftView.execute();
    rightView.execute();
    await nextTick();

    leftItem.set({ n: 2 }).update();

    expect(document.getElementById('left').innerHTML).toBe('<b>left 2</b>');
    expect(document.getElementById('right').innerHTML).toBe('<b>right 1</b>');
  });
});

describe('arguments', () => {
  test('the second constructor argument has to be an app', () => {
    expect(() => new Stratox(null, {})).toThrow(
      'Argument 2 (app) has to be a StratoxApp from Stratox.createApp(), or left out for the default app.',
    );
  });

  test('setComponent takes a function, or an [exportName, function] pair from a dynamic import', () => {
    const app = Stratox.createApp();
    function Paired() { return ''; }
    app.setComponent('Paired', ['default', Paired]);

    expect(app.getComponent('Paired')).toBe(Paired);
    expect(() => app.setComponent('Wrong', 'text')).toThrow('The argument 2 in @setComponent has to be a callable');
  });

  test('a form handler that does not extend StratoxBuilder is refused', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = Stratox.createApp({ handlers: { fields: class NotABuilder {} } });
    const view = new Stratox(null, app);
    view.form('email');
    view.execute();

    await expect(view.ready()).rejects.toThrow('The form handler needs to be extending to the class StratoxBuilder!');
    error.mockRestore();
  });
});

describe('the directory config per app (F17)', () => {
  let directory;
  beforeAll(() => {
    directory = Stratox.getConfigs('directory');
  });
  afterAll(() => {
    Stratox.setConfigs({ directory });
  });

  test('two views in one app import a module once, even with cache false', async () => {
    const app = Stratox.createApp({ directory: '/spec/fixtures/', cache: false });
    const first = new Stratox(null, app);
    first.view('AsyncFirst#appOnceA', { text: 'a' });
    first.execute();
    await first.ready();
    const loads = globalThis.asyncFirstLoads;

    const second = new Stratox(null, app);
    second.view('AsyncFirst#appOnceB', { text: 'b' });
    second.execute();
    await second.ready();

    expect(second.getResponse()).toBe('<first>b</first>');
    expect(globalThis.asyncFirstLoads).toBe(loads);
  });

  test('an app loads from its own directory', async () => {
    Stratox.setConfigs({ directory: '/nowhere/' });
    const app = Stratox.createApp({ directory: '/spec/fixtures/' });
    const view = new Stratox(null, app);
    view.view('AsyncSecond#ownDirectory', { text: 'own' });
    view.execute();
    await view.ready();

    expect(view.getResponse()).toBe('<second>own</second>');
  });
});
