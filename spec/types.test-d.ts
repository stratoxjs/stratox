// Type-level tests of the public API (roadmap 5.4). They are checked by tsc, never run:
// `npm test` runs them with Vitest's typecheck (tsconfig.spec.json). A `@ts-expect-error`
// line fails the test when the error it expects goes away.
import { describe, expectTypeOf, test } from 'vitest';
import {
  Stratox, StratoxApp, StratoxContainer, StratoxObserver, StratoxBuilder, StratoxTemplate,
  html, raw, escape, SafeHtml,
} from '../src/index.js';
import type {
  AppConfigs, Component, ComponentArgs, ComponentOutput, AnyComponent, FieldDefinition, ItemObject,
  StratoxItem, UpdateCallback, PartialResult, BlockResult, ObserverData, Factory,
} from '../src/index.js';
import type * as Entry from '../src/index.js';

describe('the package entry', () => {
  test('exports the classes and the html helpers', () => {
    expectTypeOf(Stratox).toBeConstructibleWith('#app');
    expectTypeOf(StratoxApp).toBeConstructibleWith({ morph: false });
    expectTypeOf(StratoxContainer).toBeConstructibleWith();
    expectTypeOf(StratoxObserver).toBeConstructibleWith({ a: 1 });
    expectTypeOf(html).returns.toEqualTypeOf<SafeHtml>();
    expectTypeOf(raw).returns.toEqualTypeOf<SafeHtml>();
    expectTypeOf(escape).returns.toEqualTypeOf<string>();
  });

  test('StratoxItem is a type only, not a runtime export', () => {
    expectTypeOf<typeof Entry>().not.toHaveProperty('StratoxItem');
    expectTypeOf<typeof Entry>().toHaveProperty('StratoxBuilder');
  });
});

describe('html, raw and escape', () => {
  test('take any value', () => {
    expectTypeOf(html`<p>${1}${null}${['a', raw('<b>')]}</p>`).toEqualTypeOf<SafeHtml>();
    expectTypeOf(escape(42)).toEqualTypeOf<string>();
    expectTypeOf(raw('<hr>').toString()).toEqualTypeOf<string>();
  });
});

describe('components', () => {
  test('an inline component gets typed arguments', () => {
    Stratox.setComponent('Ingress', (args) => {
      expectTypeOf(args).toEqualTypeOf<ComponentArgs>();
      expectTypeOf(args.props).toEqualTypeOf<Record<string, unknown>>();
      expectTypeOf(args.view).toEqualTypeOf<Stratox>();
      expectTypeOf(args.context).toEqualTypeOf<StratoxBuilder>();
      expectTypeOf(args.services).toEqualTypeOf<StratoxContainer>();
      expectTypeOf(args.helper).toBeUnknown();
      expectTypeOf(args.html).toEqualTypeOf(html);
      return args.html`<h1>${args.props.headline}</h1>`;
    });
  });

  test('a service passed by name is unknown until checked', () => {
    Stratox.setComponent('WithService', ({ api }) => {
      expectTypeOf(api).toBeUnknown();
      // @ts-expect-error a service has to be checked before it is called
      api();
      return typeof api === 'function' ? String(api()) : '';
    });
  });

  test('`this` is the view', () => {
    Stratox.setComponent('UsesThis', function usesThis() {
      expectTypeOf(this).toEqualTypeOf<Stratox>();
      return this.getID();
    });
  });

  test('a component typed for its own props', () => {
    interface CardProps { title: string; count?: number }
    const Card: Component<CardProps> = ({ props, html: tag }) => {
      expectTypeOf(props.title).toEqualTypeOf<string>();
      expectTypeOf(props.count).toEqualTypeOf<number | undefined>();
      return tag`<div>${props.title}</div>`;
    };
    Stratox.setComponent('Card', Card);
    Stratox.createApp().setComponent('Card', Card).setComponent('Pair', ['Pair', Card]);
    new Stratox('#app').withComponent('Card', Card);
    new Stratox('#app').view({ Card }, { title: 'Hello' });
    expectTypeOf(Card).toExtend<AnyComponent>();
  });

  test('update() takes data, a key, or callbacks', () => {
    Stratox.setComponent('Updates', ({ update }) => {
      update();
      update({ seen: true });
      update('Other#key', { a: 1 });
      update('Other#key', (data, item) => {
        expectTypeOf(data).toEqualTypeOf<Record<string, unknown>>();
        expectTypeOf(item).toEqualTypeOf<StratoxItem>();
      });
      update((data) => { data.all = true; });
      // @ts-expect-error a number is not a key or data
      update(1);
      return '';
    });
  });

  test('what a component may return', () => {
    expectTypeOf<SafeHtml>().toExtend<ComponentOutput>();
    expectTypeOf<string>().toExtend<ComponentOutput>();
    expectTypeOf<null>().toExtend<ComponentOutput>();
    // @ts-expect-error a component returns markup or text, not an object
    Stratox.setComponent('ReturnsObject', () => ({ html: '<p>' }));
    // @ts-expect-error a component is a function
    Stratox.setComponent('NotAFunction', '<p>');
  });
});

describe('Stratox', () => {
  const view = new Stratox('#app');

  test('builds views and forms', () => {
    expectTypeOf(view.view('Ingress', { headline: 'Hi' })).toEqualTypeOf<StratoxItem>();
    expectTypeOf(view.form('email')).toEqualTypeOf<StratoxItem>();
    expectTypeOf(view.execute()).toEqualTypeOf<string>();
    expectTypeOf(view.ready()).toEqualTypeOf<Promise<void>>();
    expectTypeOf(view.update()).toEqualTypeOf<Stratox>();
    expectTypeOf(view.getValues()).toEqualTypeOf<Record<string, unknown>>();
    expectTypeOf(view.partial('Ingress', {})).toEqualTypeOf<PartialResult>();
    expectTypeOf(view.partial('Ingress', {}).output).toEqualTypeOf<string>();
    expectTypeOf(view.block('Ingress', {})).toEqualTypeOf<BlockResult>();
    expectTypeOf(view.on('click', () => {})).toEqualTypeOf<SafeHtml>();
    expectTypeOf(view.bind(() => {})).toEqualTypeOf<string>();
    // @ts-expect-error the element is a selector, an element or a list of elements
    new Stratox(42);
  });

  test('callbacks get the view as `this`', () => {
    view.execute(function onExecute(observer) {
      expectTypeOf(this).toEqualTypeOf<Stratox>();
      expectTypeOf(observer).toEqualTypeOf<StratoxObserver>();
    });
    view.done(function onDone(field, observer, reason) {
      expectTypeOf(this).toEqualTypeOf<Stratox>();
      expectTypeOf(field).toEqualTypeOf<StratoxBuilder>();
      expectTypeOf(reason).toEqualTypeOf<'load' | 'update'>();
    });
    view.on('click', function onClick(props, sameView, item, event) {
      expectTypeOf(this).toEqualTypeOf<Stratox>();
      expectTypeOf(props).toEqualTypeOf<Record<string, unknown>>();
      expectTypeOf(item).toEqualTypeOf<StratoxItem>();
      expectTypeOf(event).toEqualTypeOf<Event>();
    });
    view.update('Ingress', (data, item) => {
      expectTypeOf(data).toEqualTypeOf<Record<string, unknown>>();
      expectTypeOf(item).toEqualTypeOf<StratoxItem>();
    });
    expectTypeOf<UpdateCallback>().parameters.toEqualTypeOf<[Record<string, unknown>, StratoxItem]>();
  });

  test('partial() and block() take a callback or options', () => {
    view.partial('Ingress', {}, { modify(item) { item.setData({}); } });
    view.partial('Ingress', {}, (observer) => { observer.notify(); });
    view.block('Ingress', {}, { response: (data, blockView) => { blockView.getResponse(); } });
    view.block('Ingress', {}, (data, blockView, item, element) => {
      expectTypeOf(element).toEqualTypeOf<string>();
    });
  });
});

describe('configs', () => {
  test('known keys have their types, other keys are unknown', () => {
    expectTypeOf(Stratox.getConfigs()).toEqualTypeOf<AppConfigs>();
    expectTypeOf(Stratox.getConfigs('morph')).toEqualTypeOf<boolean>();
    expectTypeOf(Stratox.getConfigs('directory')).toEqualTypeOf<string>();
    expectTypeOf(Stratox.getConfigs('mine')).toBeUnknown();
    expectTypeOf(new Stratox('#app').getConfig('cache')).toEqualTypeOf<boolean>();
    Stratox.setConfigs({ directory: '/components/', classes: { field: 'my-field' }, mine: 1 });
    // @ts-expect-error morph is a boolean
    Stratox.setConfigs({ morph: 'yes' });
  });

  test('the form handler is StratoxBuilder or a class extending it', () => {
    class MyTemplate extends StratoxTemplate {}
    Stratox.setConfigs({ handlers: { fields: MyTemplate } });
    Stratox.setConfigs({ handlers: { fields: null } });
    expectTypeOf(Stratox.getFormHandler()).toEqualTypeOf<typeof StratoxBuilder>();
    // @ts-expect-error not a form handler class
    Stratox.setConfigs({ handlers: { fields: Date } });
  });
});

describe('items', () => {
  test('setters chain, get() gives plain data', () => {
    const item = new Stratox('#app').form('email').setLabel('Email').setAttr({ type: 'email' }).setValue(3);
    expectTypeOf(item).toEqualTypeOf<StratoxItem>();
    expectTypeOf(item.get()).toEqualTypeOf<ItemObject>();
    expectTypeOf(item.get().label).toEqualTypeOf<string | number>();
    expectTypeOf(item.get().whatever).toBeUnknown();
    // @ts-expect-error attributes are an object
    item.setAttr('type');
  });

  test('a field definition', () => {
    const definition: FieldDefinition = {
      type: 'group',
      config: { nestedNames: true, controls: true },
      fields: { title: { type: 'text', label: 'Title' }, rows: { type: 'group', fields: {} } },
    };
    new Stratox('#app').form('rows', definition);
    // @ts-expect-error fields are field definitions
    const wrong: FieldDefinition = { fields: { title: 'text' } };
    expectTypeOf(wrong).toEqualTypeOf<FieldDefinition>();
  });
});

describe('custom form templates', () => {
  test('a field method on a class extending StratoxTemplate', () => {
    class RatingTemplate extends StratoxTemplate {
      rating(helper: unknown): string {
        expectTypeOf(this.value).toBeUnknown();
        expectTypeOf(this.label).toEqualTypeOf<string>();
        expectTypeOf(this.getAttr({ type: 'number' })).toEqualTypeOf<string>();
        return this.container(() => this.input(helper, { type: 'number', max: this.config.max ?? 5 }));
      }
    }
    expectTypeOf(RatingTemplate.prototype.isChecked).returns.toEqualTypeOf<boolean>();
    expectTypeOf(RatingTemplate.prototype.groupFactory).returns.toEqualTypeOf<string>();
  });

  test('field methods are found by name, so other members are unknown', () => {
    expectTypeOf(StratoxBuilder.prototype.anything).toBeUnknown();
  });
});

describe('container and observer', () => {
  test('get<T>() names what you expect; factories take any arguments', () => {
    const services = new StratoxContainer();
    services.set('api', (path: string) => fetch(path));
    expectTypeOf(services.get<string>('name')).toEqualTypeOf<string>();
    expectTypeOf(services.get('name')).toBeUnknown();
    expectTypeOf<(path: string) => Promise<Response>>().toExtend<Factory>();
  });

  test('the observer passes its data to every factory', () => {
    const observer = new StratoxObserver({ count: 0 });
    observer.factory((data) => {
      expectTypeOf(data).toEqualTypeOf<ObserverData>();
    }).listener();
    observer.set((data) => ({ count: Number(data.count) + 1 }));
  });
});
