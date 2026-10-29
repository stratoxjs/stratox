/**
 * Stratox - UI component library
 * Author: Daniel Ronkainen
 * Description:   A modern JavaScript template library that redefines how
 *                developers can effortlessly create dynamic views.
 * Copyright: Apache License 2.0
 */

import StratoxApp from './StratoxApp.js';
import type { AppConfigs, AnyComponent, Component } from './StratoxApp.js';
import StratoxContainer from './StratoxContainer.js';
import StratoxBuilder from './StratoxBuilder.js';
import type { FieldDefinition } from './StratoxBuilder.js';
import StratoxObserver from './StratoxObserver.js';
import StratoxItem from './StratoxItem.js';
import {
  addHandler, addDelegatedHandler, detachHandlers, removeHandlers, renderingComponent,
} from './StratoxHandlers.js';
import { SafeHtml } from './StratoxHtml.js';
import { morphInto } from './StratoxMorph.js';

/** A list of elements, such as a NodeList or an array; empty entries are skipped */
export interface ElementList extends Iterable<Element | null> {
  forEach(callback: (element: Element | null) => void): void;
}

/** Where a view renders: a selector (#id, .class or any query), an element, or a list of elements */
export type ViewElement = string | Element | ElementList;

/** What view(), partial() and block() take: a view name ("Card" or "Card#key"), a component, or { key: component } */
export type ViewKey = string | AnyComponent | Record<string, AnyComponent>;

/** The callback of execute(); `this` is the view */
export type ExecuteCallback = (this: Stratox, observer: StratoxObserver) => void;

/** The callback of done(): "load" after the first render, "update" after the later ones; `this` is the view */
export type DoneCallback = (
  this: Stratox, field: StratoxBuilder, observer: StratoxObserver, reason: 'load' | 'update',
) => void;

/** The callback of onload(); `this` is the view */
export type OnloadCallback = (this: Stratox, field: StratoxBuilder, observer: StratoxObserver) => void;

/** A callback of update() and updateAll(): it gets a view's data (its props) and its item */
export type UpdateCallback = (data: Record<string, unknown>, item: StratoxItem) => void;

/** A callback of bind() and on() (D-044); `this` is the view */
export type EventCallback = (
  this: Stratox, props: Record<string, unknown>, view: Stratox, item: StratoxItem, event: Event,
) => void;

/** The third argument of partial() as an object */
export interface PartialOptions {
  /** Called with the partial's item before it renders; `this` is the partial's view */
  modify?: (this: Stratox, item: StratoxItem) => void;
  /** The partial's execute() callback */
  response?: ExecuteCallback;
}

/** What partial() returns: its markup, plus the plain output, its view and its item */
export type PartialResult = SafeHtml & { output: string; view: Stratox; item: StratoxItem };

/** The block's callback, when its view has rendered */
export type BlockCallback = (data: Record<string, unknown>, view: Stratox, item: StratoxItem, element: string) => void;

/** The third argument of block() as an object */
export interface BlockOptions {
  /** Called before the block's view renders; `this` is the block's view */
  modify?: (this: Stratox, view: Stratox, item: StratoxItem, element: string) => void;
  /** Called when the block's view has rendered */
  response?: BlockCallback;
}

/** What block() returns: the placeholder's markup, plus the plain output and the block's view */
export type BlockResult = SafeHtml & { output: string; view: Stratox };

/** A callback of bindEvent(): `this` and `target` are the element the event was caught on */
export type BoundEventCallback = (this: HTMLElement, event: Event, target: HTMLElement) => void;

/** What each app counts (see countersOf()) */
interface AppCounters {
  renders: number;
  forms: number;
  componentKeys: WeakMap<AnyComponent, string>;
  componentKeyCount: number;
  timestamp: number;
}

/** A component module that build() has to import */
interface ComponentImport {
  key: string;
  file: string;
  isFieldType?: boolean;
}

// The element each form with an element binds its form events to: a field belongs to the form
// of the nearest such element (D-065)
const formRoots = new WeakMap<Element, Stratox>();

// What each app counts, kept out of StratoxApp's public API (D-042)
const appCounters = new WeakMap<StratoxApp, AppCounters>();

/**
 * The counters of an app: renders (for getID()), form markers, the key each component function
 * renders from (audit F1), and the timestamp that busts the module cache once per app (audit F17)
 */
function countersOf(app: StratoxApp): AppCounters {
  if (!appCounters.has(app)) {
    appCounters.set(app, {
      renders: 0,
      forms: 0,
      componentKeys: new WeakMap(),
      componentKeyCount: 0,
      timestamp: Date.now(),
    });
  }
  // Set above when it was missing
  return appCounters.get(app)!;
}

export default class Stratox {
  // The app of views made without one; the static API works on it (V-7, D-042)
  static #defaultApp = new StratoxApp();

  #app: StratoxApp;

  // Set by #build() and execute(), before the render flow that uses them (see execute())
  #field!: StratoxBuilder;

  #components: Record<string, StratoxItem | FieldDefinition> = {};

  #observer!: StratoxObserver;

  // Has execute() rendered once? Until then, done and the blocks wait for the onload timer.
  #hasRendered = false;

  #elem: ViewElement | null | undefined;

  #values: Record<string, unknown> = {};

  #creator: Record<string, StratoxItem> = {};

  #response: string | undefined;

  #container: StratoxContainer;

  #insertTimer: ReturnType<typeof setTimeout> | undefined;

  // Handlers of earlier renders, removed once the new markup is on the page (D-066)
  #retiredHandlers: string[] = [];

  // Ends the "recently inserted" state after the tick of an immediate write (D-066)
  #recentTimer: ReturnType<typeof setTimeout> | undefined;

  #recentlyInserted = false;

  #done: DoneCallback | undefined;

  #onload: OnloadCallback | undefined;

  #ready: Promise<void> = Promise.resolve();

  #formMarker: string | undefined;

  #blockStates: ((...args: unknown[]) => void)[] = [];

  #item: StratoxItem | Record<string, never> = {};

  #clones: Stratox[] = [];

  /**
   * Start the Stratox JS instance
   * @param elem (#elem, .elem, .elem[data-id="test"], $("#elem"))
   * @param app  From Stratox.createApp(); leave out for the default app (D-042)
   */
  constructor(elem?: ViewElement | null, app?: StratoxApp) {
    if (app !== undefined && !(app instanceof StratoxApp)) {
      throw new Error('Argument 2 (app) has to be a StratoxApp from Stratox.createApp(), or left out for the default app.');
    }
    this.#app = app ?? Stratox.#defaultApp;
    // A selector string, one DOM element or a list of elements (audit F9)
    if (typeof elem === 'string' || (typeof elem === 'object' && elem !== null)) {
      this.#elem = elem;
    }
    this.#values = {};
    // This is a container instance of Stratox passed to StratoxItem
    this.#container = new StratoxContainer();
    this.#container.set('view', this);
  }

  /**
   * The default app: views made without an app use it, and the static API works on it (D-042)
   */
  static get app(): StratoxApp {
    return Stratox.#defaultApp;
  }

  /**
   * Make an app with its own configs, components and services, for example one per island
   * on a page: new Stratox('#island', app) (V-7, D-042)
   * @param  configs  See StratoxApp.setConfigs()
   */
  static createApp(configs?: Partial<AppConfigs>): StratoxApp {
    return new StratoxApp(configs);
  }

  /**
   * Configurations of the default app
   */
  static setConfigs(configs: Partial<AppConfigs>): void {
    Stratox.#defaultApp.setConfigs(configs);
  }

  /**
   * Get config from the default app's configurations
   */
  static getConfigs(): AppConfigs;

  static getConfigs<K extends string>(key: K): AppConfigs[K];

  static getConfigs(key?: string): unknown {
    // Undefined gives every config, as getConfigs() does
    return Stratox.#defaultApp.getConfigs(key as string);
  }

  /**
   * Get the default app's form handler
   * @return the StratoxBuilder class or a class extending it
   */
  static getFormHandler(): typeof StratoxBuilder {
    return Stratox.#formHandlerOf(Stratox.#defaultApp);
  }

  /**
   * Get an app's form handler: the "handlers.fields" config, or StratoxBuilder
   * @return the StratoxBuilder class or a class extending it
   */
  static #formHandlerOf(app: StratoxApp): typeof StratoxBuilder {
    const handler = app.getConfigs('handlers').fields;
    if (handler === null || handler === undefined) {
      return StratoxBuilder;
    }
    if (handler !== StratoxBuilder && !(handler?.prototype instanceof StratoxBuilder)) {
      throw new Error('The form handler needs to be extending to the class StratoxBuilder!');
    }
    return handler;
  }

  /**
   * Register a component in the default app
   * @param  key View name/key
   * @param fn
   */
  static setComponent<Props extends object = Record<string, unknown>>(key: string, fn: Component<Props>): void {
    Stratox.#defaultApp.setComponent(key, fn);
  }

  /**
   * Register a component in this view's app
   */
  withComponent<Props extends object = Record<string, unknown>>(key: string, fn: Component<Props>): void {
    this.#app.setComponent(key, fn);
  }

  /**
   * The app this view belongs to (D-042)
   */
  getApp(): StratoxApp {
    return this.#app;
  }

  /**
   * Get a config
   * Instance based, and passed on to the builder
   */
  getConfig<K extends string>(key: K): AppConfigs[K] {
    return this.#app.getConfigs(key);
  }

  /**
   * You can set element later.
   * E.g. If you set it in your template view then it will start to auto-update on observer change!
   * @param elem (#elem, .elem, .elem[data-id="test"], $("#elem"))
   */
  setElement(elem: ViewElement): void {
    this.#elem = elem;
  }

  /**
   * You can pass objects, instances, and factories to your views
   * Re-name it to getContainer?
   */
  container(): StratoxContainer {
    return this.#app.container();
  }

  /**
   * Open new Stratox instance
   * @param  elem String element query selector
   */
  #clone(elem?: ViewElement): Stratox {
    const view = new Stratox(elem, this.#app);
    // Partials and blocks are clones made during a render; their handlers go with this view's (audit F10)
    this.#clones.push(view);
    return view;
  }

  /**
   * Retire the event handlers of the last render, also those of its partials and blocks (audit
   * F10). They keep working until the new markup is on the page, because a write can wait for
   * a timer while the old attributes are still there (D-066, audit F56).
   */
  #retireHandlers(): void {
    this.#retiredHandlers.push(...detachHandlers(this));
    this.#clones.forEach((view) => {
      view.#retireHandlers();
      this.#retiredHandlers.push(...view.#retiredHandlers);
      view.#retiredHandlers = [];
    });
    this.#clones = [];
  }

  /**
   * Remove the retired handlers: no markup on the page uses them any longer
   */
  #removeRetiredHandlers(): void {
    removeHandlers(this.#retiredHandlers);
    this.#retiredHandlers = [];
  }


  /**
   * Attach a view to specified element string
   * @example this.#attachViewToEl("#table", table, data.table)
   * @param  el   Element has string
   * @param  view Expected view function
   * @param  data Data passed to view
   * @param call
   * @param before
   * @return the new view
   */
  #attachViewToEl(
    el: string,
    view: ViewKey,
    data: Record<string, unknown> | undefined,
    call: (clone: Stratox, item: StratoxItem, el: string) => void,
    before: BlockOptions['modify'],
  ): Stratox {
    const clone = this.#clone();
    const item = clone.view(view, data);
    clone.setElement(el);

    if (typeof before === 'function') {
      before.apply(clone, [clone, item, el]);
    }

    // Ready should not be called outside of stratox class!
    const func = () => {
      clone.execute();
      if (typeof call === 'function') {
        call.apply(clone, [clone, item, el]);
      }
    };

    this.#blockStates.push(func);
    return clone;
  }

  /**
   * Easily create a view
   * @param args see "viewEngine" method
   */
  view(...args: [key: ViewKey, data?: Record<string, unknown>]): StratoxItem {
    return this.#viewEngine(...args);
  }

  /**
   * The view engine
   * Should ONLY be used in view method and extending classes
   */
  #viewEngine(key: ViewKey, data?: Record<string, unknown>): StratoxItem {
    // A component or { key: component } is replaced by its name below
    let viewKey = key as string;
    let componentKey: string | undefined;

    if (typeof key === 'function' || typeof key === 'object') {
      const component = this.#getSetCompFromKey(key);
      this.#app.setComponent(component.name, component.func);
      viewKey = component.name;
      componentKey = this.#componentKey(StratoxItem.getViewName(component.name), component.func);
    }
    // A view shown again merges into the rendered view's data; update() then renders it (audit F7)
    const viewData = this.#components[StratoxItem.getViewName(viewKey)]?.data || {};
    Object.assign(viewData, data);
    this.#creator[viewKey] = this.#initItemView(viewKey, viewData);
    if (componentKey) {
      // The item keeps its view name for update(); its type says which function renders it
      this.#creator[viewKey].setType(componentKey);
    }
    this.#item = this.#creator[viewKey];
    return this.#item;
  }

  /**
   * The registry key a component function renders from. Normally its view name ("Card#defualt").
   * A different function with the same name, or another anonymous function, gets its own key
   * ("Card#defualt~1"), so it renders itself instead of the first one (audit F1).
   */
  #componentKey(viewName: string, func: AnyComponent): string {
    const counters = countersOf(this.#app);
    let key = counters.componentKeys.get(func);
    if (!key) {
      const registered = this.#app.getComponent(viewName);
      key = viewName;
      if (registered && registered !== func) {
        counters.componentKeyCount += 1;
        key = `${viewName}~${counters.componentKeyCount}`;
      }
      counters.componentKeys.set(func, key);
      this.#app.setComponent(key, func);
    }
    return key;
  }

  /**
   * Create a partial to the view meaning it is not self contained
   * but rather a part of the view making it a static component but has better performance
   * @param key
   * @param data
   * @param call
   */
  partial(key: ViewKey, data?: Record<string, unknown>, call?: ExecuteCallback | PartialOptions): PartialResult {
    return this.#partialEngine(key, data, call);
  }

  /**
   * The partial view engine
   * Should ONLY be used in view method and extending classes
   * @param  key  View key/name, use it as a string or {viewName: "#element"}.
   * @param  data The view data
   * @param  call An execute() callback, or { modify, response }
   */
  #partialEngine(
    key: ViewKey,
    data: Record<string, unknown> | undefined,
    call: ExecuteCallback | PartialOptions | undefined,
  ): PartialResult {
    const view = this.#clone();
    const item = view.view(key, data);
    // `as`: TypeScript cannot read modify and response on the function case, where they are undefined
    if (typeof (call as PartialOptions | undefined)?.modify === 'function') {
      (call as PartialOptions).modify!.apply(view, [item]);
    }
    const output = view.execute(typeof (call as PartialOptions | undefined)?.response === 'function' ? (call as PartialOptions).response : call as ExecuteCallback | undefined);
    // Markup, so html`${view.partial(...)}` inserts it as it is (D-030); output stays the plain string
    return Object.assign(new SafeHtml(output), { output, view, item });
  }

  /**
   * Create a self contained block
   * This is a special method that need exta implementation to work!
   * @param  view  View key/name, use it as a string or {viewName: "#element"}.
   * @param data
   * @param  config  The callback when the block has rendered, or { modify, response }
   */
  block(view: ViewKey, data?: Record<string, unknown>, config?: BlockCallback | BlockOptions): BlockResult {
    const elID = this.getID(this.#genRandStr(6));
    const doneCall = (typeof config === 'function') ? config : config?.response;
    const output = `<div id="${elID}"></div>`;
    const blockView = this.#attachViewToEl(`#${elID}`, view, data, (clone, item, el) => {
      if (typeof doneCall === 'function') {
        doneCall(item.data, clone, item, el);
      }
    }, (config as BlockOptions | undefined)?.modify);

    // Markup, so html`${view.block(...)}` inserts the placeholder as it is (D-030)
    return Object.assign(new SafeHtml(output), { output, view: blockView });
  }

  getItem(): StratoxItem | Record<string, never> {
    return this.#item;
  }

  /**
   * Easily create and get multiple fields
   * @param name  Field name
   * @param data  The form data
   */
  form(name: string, data?: Record<string, unknown>): StratoxItem {
    const newObj = (this.#components[name]) ? this.#components[name] : {};
    Object.assign(newObj, data);
    this.#creator[name] = StratoxItem.form(name, data);
    this.#creator[name].setContainer(this.#container);
    return this.#creator[name];
  }

  /**
   * Get a field
   * @param  name The field name
   * @param  type The Expected field type
   * @param  data The field data e.g. label, attributes
   */
  getField(name: string, type: string, data?: Record<string, unknown>): StratoxItem {
    let newData = data;
    if (typeof data !== 'object') {
      newData = {};
    }
    // An object either way: data, or the new one
    newData!.type = type;
    return this.#clone().form(name, newData);
  }

  /**
   * Get a registered component function (audit F5, D-029)
   * @param  name The name it was registered under, by setComponent() or view()
   * @return Null when nothing is registered under the name
   */
  getComponent(name: string): AnyComponent | null {
    return this.#app.getComponent(name);
  }

  /**
   * Update view (will only execute changes to the view)
   * @param  key  Component name/key, an item, or a callback for every view; leave out to render again
   * @param  data Component data, or a callback that changes it
   */
  update(key?: string | number | StratoxItem | UpdateCallback, data?: Record<string, unknown> | UpdateCallback): this {
    if (typeof key === 'function') {
      return this.updateAll(key);
    }
    if (key === undefined) {
      this.#observer?.notify();
      return this;
    }
    if (key instanceof StratoxItem) {
      this.#components[key.getName()] = key;
    } else {
      const component = this.#findComponent(key);
      // The component is a view or form item, found by name; a missing one throws, as before
      if (typeof data === 'function') {
        data(component?.data as Record<string, unknown>, component as StratoxItem);
      } else {
        Object.assign(component!.data!, data);
      }
    }
    // Before execute() there is nothing to render yet; execute() renders the changed data (audit F8)
    this.#observer?.set(this.#components);
    return this;
  }

  /**
   * Find a view or form item by the name given to update(). A view is stored as "Card#defualt",
   * a form item under its bare name (audit F32); a view wins when both exist.
   * Before execute() the items are only in the creator list (audit F8).
   * @param  name  e.g. "Card", "Card#defualt" or a form field name
   */
  #findComponent(name: string | number): StratoxItem | FieldDefinition | undefined {
    const viewKey = StratoxItem.getViewName(name);
    const found = this.#components[viewKey] ?? this.#components[name];
    if (found) {
      return found;
    }
    const creatorItems = Object.values(this.#creator);
    return creatorItems.find((item) => item.getName() === viewKey)
      ?? creatorItems.find((item) => item.getName() === name);
  }

  /**
   * Will update all views in instance
   * @param fn
   * @param  update  false: change the data without rendering again
   */
  updateAll(fn: UpdateCallback, update?: boolean): this {
    // Before execute() the views are only in the creator list (audit F8)
    const components = this.#observer ? this.#components : this.#creator;
    Object.entries(components).forEach(([, row]) => {
      // Views and form items, or plain definitions given to add()
      fn(row?.data as Record<string, unknown>, row as StratoxItem);
    });
    if (update !== false) {
      this.#observer?.set(this.#components);
    }
    return this;
  }

  /**
   * Bind a event to a click function
   * @param  fn event callable
   * @param  update  false: change the data without rendering again
   * @return string handler
   */
  bind(fn: EventCallback, update?: boolean): string {
    // One window function for all handlers; this view's handlers are replaced on each render (audit F10)
    return addHandler(this, (event) => {
      event.preventDefault();
      this.updateAll((data, item) => {
        fn.apply(this, [data, this, item, event]);
      }, (update !== false));
    });
  }

  /**
   * Handle an event without inline JavaScript: write the returned attribute inside a tag,
   * <button ${view.on('click', fn)}>. The default action is not prevented; fn calls
   * event.preventDefault() when it needs to (D-044).
   * Called in a component, fn gets that component's props and item only (D-064, audit F53);
   * called outside a component, it is called for every view, as in bind().
   * @param  eventName  e.g. "click", "input", "change", "submit"
   * @param  fn         (props, view, item, event), this is the view
   * @param  update     false: change the data without rendering again
   * @return e.g. data-stratox-click="7"
   */
  on(eventName: string, fn: EventCallback, update?: boolean): SafeHtml {
    if (typeof eventName !== 'string' || !/^[a-z]+$/.test(eventName)) {
      throw new Error(`Argument 1 (eventName) has to be an event name in lowercase letters, such as "click"; got "${String(eventName)}".`);
    }
    const component = renderingComponent(this);
    // Registered with the view, so it is replaced on the view's next render (audit F10)
    const attribute = addDelegatedHandler(this, eventName, (event) => {
      if (!component) {
        this.updateAll((data, item) => {
          fn.apply(this, [data, this, item, event]);
        }, (update !== false));
        return;
      }
      // A view's item, or the definition of a component used as a form field
      fn.apply(this, [component.props, this, component.item as StratoxItem, event]);
      if (update !== false) {
        this.#observer?.set(this.#components);
      }
    });
    return new SafeHtml(attribute);
  }

  /**
   * Has view loaded?
   */
  hasView(): boolean {
    return (typeof this.#response === 'string');
  }

  /**
   * Get a somewhat unique identifier
   * @param  prefix Add a prefix to view count
   */
  getID(prefix?: string): string {
    let newPrefix = prefix;
    if (typeof prefix !== 'string') {
      newPrefix = 'el';
    }
    return `stratox-${newPrefix}-${this.#getViewCount()}`;
  }

  /**
   * Get a random string
   */
  #genRandStr(length: number, prefixArg?: string, suffixArg?: string): string {
    let prefix = prefixArg;
    let suffix = suffixArg;
    if (typeof prefixArg !== 'string') {
      prefix = '';
    }
    if (typeof suffixArg !== 'string') {
      suffix = '';
    }
    return prefix + Math.random().toString(36).substring(2, 2 + length) + suffix;
  }

  /**
   * Get view response
   */
  getResponse(): string {
    return (this.#response ?? '');
  }

  /**
   * Trigger callback when script is ready
   */
  eventOnload(fn: () => void, time = 0): void {
    setTimeout(fn, time);
  }

  /**
   * Set form values
   */
  setValues(values: Record<string, unknown>): void {
    if (typeof values !== 'object') throw new Error('The argument 1 has to be an object');
    this.#values = values;
    // After execute() the builder holds the values too; give it the new object, so the next render shows it (audit F46)
    this.#field?.setValues(values);
  }

  /**
   * Get the form values: the object given to setValues(), kept up to date while the user
   * types and adds or removes group rows (V-9). It is the same object, not a copy.
   */
  getValues(): Record<string, unknown> {
    return this.#values;
  }

  /**
   * Advanced option to add view and form data
   * @param key  The view key/name or object form StratoxItem instance
   * @param data Pass data to view; needed with a key
   */
  add(key: string | StratoxItem, data?: FieldDefinition): this {
    if (key instanceof StratoxItem) {
      this.#components[key.getName()] = key;
    } else {
      this.#components[key] = data!;
    }
    return this;
  }

  /**
   * Get DOM element
   * @return the list of elements, or null or undefined when there is none
   */
  getElement(): ElementList | null | undefined {
    // A selector and a single element both become a list, so html() can loop over it (audit F39)
    const isList = typeof (this.#elem as Partial<ElementList> | null | undefined)?.forEach === 'function';
    if (typeof this.#elem === 'string' || (this.#elem && !isList)) {
      this.#elem = this.#setSelector(this.#elem as string | Element);
    }
    return this.#elem as ElementList | null | undefined;
  }

  /**
   * Get current view count
   */
  #getViewCount(): number {
    return countersOf(this.#app).renders;
  }

  /**
   * Build the response: find every component, import the missing ones from the "directory"
   * config, and call `call` with the form builder once, when all of them are there (see execute())
   * @return settles once every component has rendered (V-2)
   */
  async #build(call: (field: StratoxBuilder) => void): Promise<void> {
    const Handler = Stratox.#formHandlerOf(this.#app);

    // The builder reads items and plain definitions alike
    this.#field = new Handler(this.#components as Record<string, FieldDefinition>, 'view', this.#app.getConfigs(), this, this.#app.container());
    const hasGroup = Object.values(this.#components).some((item) => item?.type === 'group');
    if (!this.#elem && hasGroup) {
      // Without a root element the group events go to body; the marker tells this form's fields apart (audit F42)
      if (!this.#formMarker) {
        countersOf(this.#app).forms += 1;
        this.#formMarker = String(countersOf(this.#app).forms);
      }
      this.#field.formMarker = this.#formMarker;
    }

    // Values are used to trigger magic methods
    this.#field.setValues(this.#values);

    // Without imports this renders at once, so execute() can return the output (V-2)
    const imports = this.#findImports();
    if (imports.length > 0) {
      await Promise.all(imports.map(({ key, file, isFieldType }) => (
        isFieldType ? this.#importFieldType(key) : this.#importComponent(key, file)
      )));
    }
    if (typeof call === 'function') {
      call(this.#field);
    }
  }

  /**
   * Find the components that build() has to import from the "directory" config.
   * "Card#key" renders the component registered as "Card" if there is one: it is registered
   * under its key here. Otherwise it renders the module Card.js.
   * A form field, or a group child at any depth, whose type is neither a field method nor a
   * registered component renders the module named by its type: "Card" loads Card.js (audit F45).
   */
  #findImports(): ComponentImport[] {
    const imports: ComponentImport[] = [];
    Object.entries(this.#components).forEach(([key, data]) => {
      if (data.compType === 'form') {
        this.#findFieldImports(data, imports);
        return;
      }
      // A number or no type is looked up as text, and found or not
      if (this.#field.hasComponent(data.type as string)) {
        return;
      }
      const file = key.split('#')[0];
      const component = this.#field.hasComponent(file);
      if (typeof component === 'function') {
        this.#app.setComponent(key, component);
        return;
      }
      imports.push({ key, file });
    });
    return imports;
  }

  /**
   * Add the field types of a form field and its group children that build() has to import
   * @param  field    A form item or a group child definition
   * @param  imports  Added to; each type once
   */
  #findFieldImports(field: StratoxItem | FieldDefinition, imports: ComponentImport[]): void {
    const { type } = field;
    const isKnown = this.#field.hasComponent(type as string) || imports.some((item) => item.key === type);
    if (typeof type === 'string' && type !== '' && !isKnown) {
      imports.push({ key: type, file: type, isFieldType: true });
    }
    if (typeof field.fields === 'object' && field.fields !== null) {
      Object.values(field.fields).forEach((child) => this.#findFieldImports(child as FieldDefinition, imports));
    }
  }

  /**
   * Import the module for a field type from the "directory" config. If it cannot be loaded,
   * only that field is left out: the error is logged and the rest of the form renders (audit F16).
   * @param  type  The field type, e.g. "Card" for Card.js
   */
  async #importFieldType(type: string): Promise<void> {
    try {
      await this.#importComponent(type, type);
    } catch (error) {
      console.error(`The field type "${type}" is not a field of the form handler, a registered component or a module in the "directory" config.`, error);
    }
  }

  /**
   * Import a component module from the "directory" config and register it under `key`
   * @param  key   The view key, e.g. "Card#key"
   * @param  file  The file name without ".js", e.g. "Card"
   */
  async #importComponent(key: string, file: string): Promise<void> {
    let dir = this.#app.getConfigs('directory');
    if (!dir.endsWith('/')) dir += '/';
    const module = await import(/* @vite-ignore */ `${dir}${file}.js${this.#cacheParam()}`);
    Object.entries(module).forEach((entry) => {
      // An export of the module; setComponent() throws when it is not a function
      this.#app.setComponent(key, entry as [string, Component]);
    });
  }

  /**
   * Build, process and execute to DOM
   *
   * Render flow: the first execute() gives the views to an observer and calls build(), which
   * calls #startRendering() once, when every component is there: at once if none has to be
   * imported, otherwise after all imports (V-2, audit F43). A component error is logged and
   * rejects ready(); it is not left as an unhandled rejection (audit F3).
   * #startRendering() makes every notify of the observer render, renders, calls `call`, starts
   * the form events and, after a timer, calls done with "load", onload and the blocks. Later
   * execute() and update() calls notify the observer; those renders call done with "update"
   * and load the blocks at once.
   * @return the response; empty until the components have rendered
   */
  execute(call?: ExecuteCallback): string {
    // Already built: render again
    if (typeof this.#observer === 'object') {
      this.#observer.notify();
      return this.getResponse();
    }

    this.#prepareViews();
    this.#observer = new StratoxObserver(this.#components);
    this.#ready = this.#build((field) => this.#startRendering(field, call));
    this.#ready.catch((error) => console.error(error));
    return this.getResponse();
  }

  /**
   * Render on every notify of the observer, and render now (see execute())
   * @param field
   * @param  call  The callback of execute()
   */
  #startRendering(field: StratoxBuilder, call: ExecuteCallback | undefined): void {
    // A render that this render triggers itself, from done or a block, is skipped
    let isRendering = false;
    this.#observer.factory(() => {
      if (isRendering) {
        return;
      }
      countersOf(this.#app).renders += 1;
      this.#retireHandlers();
      this.#response = field.get();
      isRendering = true;

      if (this.#elem && (typeof this.#response === 'string') && this.#response) {
        this.#insertHtml();
      } else {
        // Nothing to write: the old handlers go now
        this.#removeRetiredHandlers();
      }
      // The first render leaves done and the blocks to the timer below
      if (this.#hasRendered) {
        if (typeof this.#done === 'function') {
          this.#done.apply(this, [field, this.#observer, 'update']);
        }
        this.#loadBlockStates(field);
      }
      this.#hasRendered = true;
      isRendering = false;
    });

    this.#observer.listener().notify();
    // The first update after execute() writes at once (see insertHtml())
    this.#recentlyInserted = false;

    if (typeof call === 'function') {
      call.apply(this, [this.#observer]);
    }
    // A form with an element follows the user, with or without a group, so getValues() is current
    // (D-065, audit F54). A form without one still needs a group: only then are its fields marked (audit F42).
    if (this.#elem && (this.#hasFormFields() || field.hasGroupEvents())) {
      // A list by now: the render wrote into it through getElement()
      this.#bindFormEvents(this.#elem as ElementList);
    } else if (field.hasGroupEvents()) {
      this.#bindFormEvents('body');
    }

    this.eventOnload(() => {
      if (typeof this.#done === 'function' && this.#hasRendered) {
        this.#done.apply(this, [field, this.#observer, 'load']);
      }
      if (typeof this.#onload === 'function') {
        this.#onload.apply(this, [field, this.#observer]);
      }
      this.#loadBlockStates(field);
    });
  }

  /**
   * Wait for the last execute(): resolves when every component, also the ones loaded from
   * the "directory" config, has rendered; rejects with the first error (V-2, audit F3).
   * Before the first execute() it is already resolved.
   */
  ready(): Promise<void> {
    return this.#ready.then(() => undefined);
  }

  onload(fn: OnloadCallback): void {
    this.#onload = fn;
  }

  done(fn: DoneCallback): void {
    this.#done = fn;
  }

  /**
   * Does this view have form fields? Items from form() and plain definitions from add() are
   * fields; items from view() are not.
   */
  #hasFormFields(): boolean {
    return Object.values(this.#components).some((item) => item?.compType !== 'view');
  }

  /**
   * Bind the form events: typing writes into the values object, and the group buttons add
   * and delete rows
   * @param  elem  The view's elements, or "body" for a form without a root element
   */
  #bindFormEvents(elem: string | ElementList): void {
    if (typeof elem !== 'string') {
      elem.forEach((element) => {
        if (element) formRoots.set(element, this);
      });
    }
    const bind = () => {
      this.bindEvent(elem, 'input', (event, target) => {
        if (!this.#ownsElement(target)) return;
        const key = target.dataset.name;
        const type = target.getAttribute('type');
        // The events come from form controls
        let value: unknown = ((target as HTMLInputElement).value ?? '');
        if (target.nodeName === 'SELECT' && (target as HTMLSelectElement).multiple) {
          // value gives only the first selected option; the field takes them all (D-065)
          value = [...(target as HTMLSelectElement).selectedOptions].map((option) => option.value);
        } else if (type === 'checkbox' && (target as HTMLInputElement).name.endsWith('[]')) {
          // A checkbox with several items keeps an array of its checked values (audit F40)
          const boxes = [...(event.currentTarget as Element).querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
          value = boxes
            .filter((box) => box.dataset.name === key && box.checked && this.#ownsElement(box))
            .map((box) => box.value);
        } else if (type === 'checkbox' || type === 'radio') {
          value = (target as HTMLInputElement).checked ? value : 0;
        }
        this.#editFieldValue(key!, value);
      });

      // One listener decides add or delete before anything renders: an update changes elements
      // in place (D-043), so a second listener could see the clicked button turned into another one
      this.bindEvent(elem, 'click', '.wa-field-group-btn, .wa-field-group-delete-btn', (event, target) => {
        if (!this.#ownsElement(target)) return;
        event.preventDefault();
        // The group buttons have both, see groupFactory()
        const key = target.dataset.name!;
        const position = parseInt(target.dataset.position!, 10);
        if (target.classList.contains('wa-field-group-delete-btn')) {
          this.#deleteGroupField(key, position);
        } else {
          this.#addGroupField(key, position, target.classList.contains('after'));
        }
      });
    };
    // Bind now when the element is in the page, so the buttons work from the first render; else
    // after a tick, for code that inserts the output itself. Not through onload(), which is the
    // user's callback (audit F49).
    const elements = typeof elem === 'string' ? this.#setSelector(elem) : elem;
    if ([...(elements ?? [])].some(Boolean)) {
      bind();
    } else {
      this.eventOnload(bind);
    }
  }

  /**
   * Is this element one of this form's fields? A form without a root element listens on body and
   * takes only the elements in its own marked containers (audit F42, F48). Any other form takes
   * the elements that are not marked by such a form, and whose nearest form element is its own:
   * a form inside this form's element keeps its fields (D-065).
   */
  #ownsElement(element: Element): boolean {
    const marked = element.closest<HTMLElement>('[data-stratox]');
    if (this.#formMarker) {
      return marked?.dataset.stratox === this.#formMarker;
    }
    if (marked) return false;
    for (let node: Element | null = element; node; node = node.parentElement) {
      const owner = formRoots.get(node);
      if (owner) return owner === this;
    }
    // Not reached for a form with an element: its listener sits on that element
    return true;
  }



  /**
   * Prepare all views from data
   */
  #prepareViews(): void {
    if (Object.keys(this.#creator).length > 0) {
      Object.values(this.#creator).forEach((item) => {
        // An item passed to a group's setFields renders inside the group only (audit F37)
        if (!item.inGroup) this.add(item);
      });
    }
  }

  /**
   * This will load all block states when they are ready
   */
  #loadBlockStates(field: StratoxBuilder): void {
    if (this.#blockStates.length > 0) {
      for (let i = 0; i < this.#blockStates.length; i++) {
        this.#blockStates[i].apply(this, [field, this.#observer]);
      }
    }
    this.#blockStates = [];
  }

  /**
   * Traverse the values from jointName
   * @param obj
   * @param keys
   * @param  fn   Used to make changes to value
   */
  #modifyValue(
    obj: Record<string, unknown>,
    keys: string[],
    fn: (parent: Record<string, unknown>, lastKey: string) => void,
  ): void {
    let currentObj = obj;
    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i];
      if (currentObj[key] === undefined || typeof currentObj[key] !== 'object') {
        currentObj[key] = {};
      }
      // An object: made one above when it was not
      currentObj = currentObj[key] as Record<string, unknown>;
    }
    const lastKey = keys[keys.length - 1];
    fn(currentObj, lastKey);
  }

  /**
   * Create a grouped field
   * @param key
   * @param pos
   * @param after (before (false) / after (true))
   */
  #addGroupField(key: string, pos: number, after: boolean): Record<string, unknown> {
    const names = key.split(',');
    const values = this.#values;
    let position = pos;

    if (after) position += 1;
    this.#modifyValue(values, names, (parent, lastKey) => {
      // The group's rows: an array, or an object of rows
      if (!Array.isArray(parent[lastKey])) parent[lastKey] = Object.values(parent[lastKey] as object);
      (parent[lastKey] as unknown[]).splice(position, 0, {});
    });

    this.#observer.notify();
    return values;
  }

  /**
   * Delete a grouped field
   */
  #deleteGroupField(key: string, pos: number): Record<string, unknown> {
    const names = key.split(',');
    const values = this.#values;

    this.#modifyValue(values, names, (parent, lastKey) => {
      // The group's rows
      if ((parent[lastKey] as unknown[]).length > 1) {
        (parent[lastKey] as unknown[]).splice(pos, 1);
      }
    });

    this.#observer.notify();
    return values;
  }

  /**
   * Will save the value changes to field value object
   * @param  key  A comma path, or its parts
   * @param value
   */
  #editFieldValue(key: string | string[], value: unknown): Record<string, unknown> {
    const names = Array.isArray(key) ? key : key.split(',');
    this.#modifyValue(this.#values, names, (parent, lastKey) => {
      parent[lastKey] = value;
    });
    return this.#values;
  }

  /**
   * Insert HTML, will protect you from unintended DOM Propagation and
   * keep High performance even though DOM would be stuck in a 100000 loop!
   */
  #insertHtml(): void {
    // Called only with a response (see #startRendering())
    if (this.#isPropagationProtected() === false || !this.#recentlyInserted) {
      this.#recentlyInserted = true;
      this.#html(this.#response!);
      // Only renders in the same tick are combined: from the next tick on, an update writes at
      // once again, not only after a deferred write (D-066, audit F55)
      if (this.#recentTimer !== undefined) clearTimeout(this.#recentTimer);
      this.#recentTimer = setTimeout(() => {
        this.#recentlyInserted = false;
      }, 0);
    } else {
      // DOM Propagation protection
      // Will be triggered if same DOM el is trigger consequently
      if (this.#insertTimer !== undefined) clearTimeout(this.#insertTimer);
      this.#insertTimer = setTimeout(() => {
        this.#recentlyInserted = false;
        this.#html(this.#response!);
      }, 0);
    }
  }

  /**
   * Is DOM propagation protection on? Reads the config key "propagation", and the
   * misspelled "popegation" that older code uses. When both are set, "propagation" wins.
   */
  #isPropagationProtected(): boolean {
    return this.#app.getConfigs('propagation') ?? this.#app.getConfigs('popegation');
  }

  /**
   * Set selector/element
   */
  #setSelector(elem: string | Element): ElementList | null {
    if (typeof document === 'object') {
      if (typeof elem === 'object') {
        return [elem];
      }
      if (elem.indexOf('#') === 0) {
        return [document.getElementById(elem.substring(1))];
      }
      return document.querySelectorAll(elem);
    }
    return null;
  }

  /**
   * Write HTML into the view's element(s). Content that is there already is updated in place,
   * so focus and typed text survive; the config morph: false replaces it instead (D-043).
   */
  #html(out: string): void {
    const elements = this.getElement();
    if (!elements) {
      this.#removeRetiredHandlers();
      return;
    }
    const morph = this.#app.getConfigs('morph') !== false;
    elements.forEach((element) => {
      if (!element) {
        return;
      }
      if (morph && element.hasChildNodes()) {
        morphInto(element, out);
      } else {
        element.innerHTML = out;
      }
    });
    // The new markup is on the page, so the handlers of the old one go
    this.#removeRetiredHandlers();
  }

  /**
   * Easy to work with event handler
   * @param  args  (elements, event, callback) or (elements, event, selector, callback): with a
   *               selector, the callback gets the closest element that matches it
   */
  bindEvent(...args: [
    selector: string | ElementList,
    event: string,
    elemOrCallback: string | BoundEventCallback,
    call?: BoundEventCallback,
  ]): void {
    const [selector, event, elem, call] = args;
    // A selector that finds nothing outside a browser gives null, and throws below, as before
    const elements = typeof selector === 'string' ? this.#setSelector(selector)! : selector;
    const callback = typeof elem === 'function' ? elem : call!;
    const target = typeof elem === 'string' ? elem : null;

    elements.forEach((item) => {
      if (item) {
        const el: Element & { off?: () => void } = item;
        const eventHandler = (e: Event) => {
          // The event comes from an element
          let targetElem = e.target as HTMLElement | null;
          if (target) targetElem = (e.target as HTMLElement).closest<HTMLElement>(target);
          if (targetElem) callback.apply(targetElem, [e, targetElem]);
        };
        el.addEventListener(event, eventHandler);
        // off() removes every listener bindEvent added to the element, not only the last (audit F41)
        const previousOff = el.off;
        el.off = () => {
          el.removeEventListener(event, eventHandler);
          if (typeof previousOff === 'function') previousOff();
        };
      }
    });
  }

  /**
   * Will pass on container
   */
  #initItemView(key: string, obj: Record<string, unknown>): StratoxItem {
    const item = StratoxItem.view(key, obj);
    item.setContainer(this.#container);
    return item;
  }

  /**
   * Get cache parameter
   */
  #cacheParam(): string {
    // One timestamp per app, so a page load imports a module once per app (audit F17)
    return this.#app.getConfigs('cache') === false ? `?v=${countersOf(this.#app).timestamp}` : '';
  }

  /**
   * Return possible component setter
   */
  #getSetCompFromKey(key: AnyComponent | Record<string, AnyComponent>): { name: string; func: AnyComponent } {
    if (typeof key === 'object') {
      const keys = Object.keys(key);
      const func = key[keys[0]];
      return { name: `${func.name}#${keys[0]}`, func };
    }
    return { name: key.name, func: key };
  }
}
