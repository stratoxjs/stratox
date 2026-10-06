/**
 * Stratox - UI component library
 * Author: Daniel Ronkainen
 * Description:   A modern JavaScript template library that redefines how
 *                developers can effortlessly create dynamic views.
 * Copyright: Apache License 2.0
 */

import StratoxApp from './StratoxApp.js';
import StratoxContainer from './StratoxContainer.js';
import StratoxBuilder from './StratoxBuilder.js';
import StratoxObserver from './StratoxObserver.js';
import StratoxItem from './StratoxItem.js';
import { addHandler, addDelegatedHandler, clearHandlers } from './StratoxHandlers.js';
import { SafeHtml } from './StratoxHtml.js';
import { morphInto } from './StratoxMorph.js';

// What each app counts, kept out of StratoxApp's public API (D-042)
const appCounters = new WeakMap();

/**
 * The counters of an app: renders (for getID()), form markers, the key each component function
 * renders from (audit F1), and the timestamp that busts the module cache once per app (audit F17)
 * @param  {StratoxApp} app
 * @return {object}
 */
function countersOf(app) {
  if (!appCounters.has(app)) {
    appCounters.set(app, {
      renders: 0,
      forms: 0,
      componentKeys: new WeakMap(),
      componentKeyCount: 0,
      timestamp: Date.now(),
    });
  }
  return appCounters.get(app);
}

export default class Stratox {
  // The app of views made without one; the static API works on it (V-7, D-042)
  static #defaultApp = new StratoxApp();

  #app;

  #field;

  #components = {};

  #observer;

  // Has execute() rendered once? Until then, done and the blocks wait for the onload timer.
  #hasRendered = false;

  #elem;

  #values = {};

  #creator = {};

  #response;

  #container;

  #insertTimer;

  #recentlyInserted = false;

  #done;

  #onload;

  #ready = Promise.resolve();

  #formMarker;

  #blockStates = [];

  #item = {};

  #clones = [];

  /**
   * Start the Stratox JS instance
   * @param {string|object} elem (#elem, .elem, .elem[data-id="test"], $("#elem"))
   * @param {StratoxApp} app  From Stratox.createApp(); leave out for the default app (D-042)
   * @return {self}
   */
  constructor(elem, app) {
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
   * @return {StratoxApp}
   */
  static get app() {
    return Stratox.#defaultApp;
  }

  /**
   * Make an app with its own configs, components and services, for example one per island
   * on a page: new Stratox('#island', app) (V-7, D-042)
   * @param  {object} configs  See StratoxApp.setConfigs()
   * @return {StratoxApp}
   */
  static createApp(configs) {
    return new StratoxApp(configs);
  }

  /**
   * Configurations of the default app
   * @param {object} configs
   */
  static setConfigs(configs) {
    Stratox.#defaultApp.setConfigs(configs);
  }

  /**
   * Get config from the default app's configurations
   * @param  {string|empty} key
   * @return {mixed}
   */
  static getConfigs(key) {
    return Stratox.#defaultApp.getConfigs(key);
  }

  /**
   * Get the default app's form handler
   * @return {StratoxBuilder} the StratoxBuilder class or a class extending it
   */
  static getFormHandler() {
    return Stratox.#formHandlerOf(Stratox.#defaultApp);
  }

  /**
   * Get an app's form handler: the "handlers.fields" config, or StratoxBuilder
   * @param  {StratoxApp} app
   * @return {StratoxBuilder} the StratoxBuilder class or a class extending it
   */
  static #formHandlerOf(app) {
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
   * @param  {string}   key View name/key
   * @param  {Function} fn
   * @return {void}
   */
  static setComponent(key, fn) {
    Stratox.#defaultApp.setComponent(key, fn);
  }

  /**
   * Register a component in this view's app
   * @param  {string}   key
   * @param  {Function} fn
   * @return {void}
   */
  withComponent(key, fn) {
    this.#app.setComponent(key, fn);
  }

  /**
   * The app this view belongs to (D-042)
   * @return {StratoxApp}
   */
  getApp() {
    return this.#app;
  }

  /**
   * withObserver Immutable
   * used to either create a new instance or access global callbacks
   * Observer has a Global notify callback listener that will be triggered
   * every time observer is updated
   * @return {StratoxObserver}
   */
  static withObserver() {
    return StratoxObserver;
  }

  /**
   * Observer
   * @return {StratoxObserver}
   */
  observer() {
    return this.#observer;
  }

  /**
   * Get a config
   * Instance based, and passed on to the builder
   * @param  {string} key
   * @return {mixed}
   */
  getConfig(key) {
    return this.#app.getConfigs(key);
  }

  /**
   * You can set element later.
   * E.g. If you set it in your template view then it will start to auto-update on observer change!
   * @param {string|object} elem (#elem, .elem, .elem[data-id="test"], $("#elem"))
   */
  setElement(elem) {
    this.#elem = elem;
  }

  /**
   * You can pass objects, instances, and factories to your views
   * Re-name it to getContainer?
   * @return {StratoxContainer}
   */
  container() {
    return this.#app.container();
  }

  /**
   * Open new Stratox instance
   * @param  {string} elem String element query selector
   * @return {Stratox}
   */
  clone(elem) {
    const view = new Stratox(elem, this.#app);
    // Partials and blocks are clones made during a render; their handlers go with this view's (audit F10)
    this.#clones.push(view);
    return view;
  }

  /**
   * Remove the event handlers of the last render, also those of its partials and blocks (audit F10)
   * @return {void}
   */
  #clearHandlers() {
    clearHandlers(this);
    this.#clones.forEach((view) => view.#clearHandlers());
    this.#clones = [];
  }

  /**
   * Attach a view to specified element string
   * @example this.attachViewToEl("#table", table, data.table)
   * @param  {string} el   Element has string
   * @param  {function} view Expected view function
   * @param  {object} data Data passed to view
   * @return {self}
   */
  attachViewToEl(el, view, data, call, before) {
    const clone = this.clone();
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
   * @param see "viewEngine" method
   */
  view(...args) {
    return this.viewEngine(...args);
  }

  /**
   * The view engine
   * Should ONLY be used in view method and extending classes
   * @param  {string|function|object} key
   * @param  {object|StratoxFetch} data
   * @return {StratoxItem}
   */
  viewEngine(key, data) {
    let viewKey = key;
    let componentKey;

    if (typeof key === 'function' || typeof key === 'object') {
      const comp = this.#getSetCompFromKey(key);
      this.#app.setComponent(comp.name, comp.func);
      viewKey = comp.name;
      componentKey = this.#componentKey(StratoxItem.getViewName(comp.name), comp.func);
    }
    // A view shown again merges into the rendered view's data; update() then renders it (audit F7)
    const newObj = this.#components[StratoxItem.getViewName(viewKey)]?.data || {};
    Object.assign(newObj, data);
    this.#creator[viewKey] = this.#initItemView(viewKey, newObj);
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
   * @param  {string}   viewName
   * @param  {function} func
   * @return {string}
   */
  #componentKey(viewName, func) {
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
   * @param see "partialEngine" method
   */
  partial(key, data, call) {
    return this.partialEngine(key, data, call);
  }

  /**
   * The partial view engine
   * Should ONLY be used in view method and extending classes
   * @param  {string|object|function} key  View key/name, use it as a string or {viewName: "#element"}.
   * @param  {object} data The view data
   * @param  {callable|object} call
   * @return {object|string}
   */
  partialEngine(key, data, call) {
    const view = this.clone();
    const item = view.view(key, data);
    if (typeof call?.modify === 'function') {
      call.modify.apply(view, [item]);
    }
    const output = view.execute(typeof call?.response === 'function' ? call.response : call);
    // Markup, so html`${view.partial(...)}` inserts it as it is (D-030); output stays the plain string
    return Object.assign(new SafeHtml(output), { output, view, item });
  }

  /**
   * Create a self contained block
   * This is a special method that need exta implementation to work!
   * @param  {string|object|function} view  View key/name, use it as a string or {viewName: "#element"}.
   * @param  {object|StratoxFetch} data
   * @param  {object} config
   * @return {string}
   */
  block(view, data, config) {
    const elID = this.getID(this.genRandStr(6));
    const doneCall = (typeof config === 'function') ? config : config?.response;
    const output = `<div id="${elID}"></div>`;
    const inst = this.attachViewToEl(`#${elID}`, view, data, (instArg, item, el) => {
      if (typeof doneCall === 'function') {
        doneCall(item.data, instArg, item, el);
      }
    }, config?.modify);

    // Markup, so html`${view.block(...)}` inserts the placeholder as it is (D-030)
    return Object.assign(new SafeHtml(output), { output, view: inst });
  }

  getItem() {
    return this.#item;
  }

  /**
   * Easily create and get multiple fields
   * @param {string} name  Field name
   * @param {object} data  The form data
   * @return {StratoxItem} (will return an instance of StratoxItem)
   */
  form(name, data) {
    const newObj = (this.#components[name]) ? this.#components[name] : {};
    Object.assign(newObj, data);
    this.#creator[name] = StratoxItem.form(name, data);
    this.#creator[name].setContainer(this.#container);
    return this.#creator[name];
  }

  /**
   * Get a field
   * @param  {string} name The field name
   * @param  {string} type The Expected field type
   * @param  {object} data The field data e.g. label, attributes
   * @return {StratoxItem|string}
   */
  getField(name, type, data) {
    let newData = data;
    if (typeof data !== 'object') {
      newData = {};
    }
    newData.type = type;
    return this.clone().form(name, newData);
  }

  /**
   * Get a registered component function (audit F5, D-029)
   * @param  {string} name The name it was registered under, by setComponent() or view()
   * @return {function|null} Null when nothing is registered under the name
   */
  getComponent(name) {
    return this.#app.getComponent(name);
  }

  /**
   * Get component object in its purest form
   * @return {object}
   */
  read() {
    return this.#components;
  }

  /**
   * Update view (will only execute changes to the view)
   * @param  {string|StratoxItem} key  Component name/key
   * @param  {object|callable} data Component data
   * @return {void}
   */
  update(key, data) {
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
      if (typeof data === 'function') {
        data(component?.data, component);
      } else {
        Object.assign(component.data, data);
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
   * @param  {string} name  e.g. "Card", "Card#defualt" or a form field name
   * @return {StratoxItem|object|undefined}
   */
  #findComponent(name) {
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
   * @param  {callable} fn
   * @return {self}
   */
  updateAll(fn, update) {
    // Before execute() the views are only in the creator list (audit F8)
    const components = this.#observer ? this.#components : this.#creator;
    Object.entries(components).forEach(([name, row]) => {
      fn(row?.data, row);
    });
    if (update !== false) {
      this.#observer?.set(this.#components);
    }
    return this;
  }

  /**
   * Bind a event to a click function
   * @param  {Function} fn event callable
   * @return {string}      string handler
   */
  bind(fn, update) {
    const inst = this;
    // One window function for all handlers; this view's handlers are replaced on each render (audit F10)
    return addHandler(this, (event) => {
      event.preventDefault();
      inst.updateAll((data, item) => {
        fn.apply(inst, [data, inst, item, event]);
      }, (update !== false));
    });
  }

  /**
   * Handle an event without inline JavaScript: write the returned attribute inside a tag,
   * <button ${view.on('click', fn)}>. The callback and update work as in bind(), but the
   * default action is not prevented; fn calls event.preventDefault() when it needs to (D-044).
   * @param  {string}   eventName  e.g. "click", "input", "change", "submit"
   * @param  {function} fn         (props, view, item, event), this is the view
   * @param  {boolean}  update     false: change the data without rendering again
   * @return {SafeHtml} e.g. data-stratox-click="7"
   */
  on(eventName, fn, update) {
    if (typeof eventName !== 'string' || !/^[a-z]+$/.test(eventName)) {
      throw new Error(`Argument 1 (eventName) has to be an event name in lowercase letters, such as "click"; got "${String(eventName)}".`);
    }
    // Registered with the view, so it is replaced on the view's next render (audit F10)
    const attribute = addDelegatedHandler(this, eventName, (event) => {
      this.updateAll((data, item) => {
        fn.apply(this, [data, this, item, event]);
      }, (update !== false));
    });
    return new SafeHtml(attribute);
  }

  /**
   * Has view loaded?
   * @return {Boolean}
   */
  hasView() {
    return (typeof this.#response === 'string');
  }

  /**
   * Get a somewhat unique identifier
   * @param  {string} prefix Add a prefix to view count
   * @return {string}
   */
  getID(prefix) {
    let newPrefix = prefix;
    if (typeof prefix !== 'string') {
      newPrefix = 'el';
    }
    return `stratox-${newPrefix}-${this.getViewCount()}`;
  }

  /**
   * Get a unique elemnt string name
   * @param  {string} prefix
   * @return {string}
   */
  getUniqueElem(prefix) {
    let newPrefix = prefix;
    if (typeof prefix !== 'string') {
      newPrefix = 'el';
    }
    return this.getID(`${this.genRandStr(8)}-${newPrefix}`);
  }

  /**
   * Get a random string
   * @param  {int} length
   * @return {string}
   */
  genRandStr(length, pad, pad2) {
    let p1 = pad;
    let p2 = pad2;
    if (typeof pad !== 'string') {
      p1 = '';
    }
    if (typeof pad2 !== 'string') {
      p2 = '';
    }
    return p1 + Math.random().toString(36).substring(2, 2 + length) + p2;
  }

  /**
   * Get view response
   * @return {string}
   */
  getResponse() {
    return (this.#response ?? '');
  }

  /**
   * Trigger callback when script is ready
   * @param  {Function} fn
   * @param  {number} time
   * @return {void}
   */
  eventOnload(fn, time = 0) {
    setTimeout(fn, time);
  }

  /**
   * Set form values
   * @param {object} values
   */
  setValues(values) {
    if (typeof values !== 'object') throw new Error('The argument 1 has to be an object');
    this.#values = values;
    // After execute() the builder holds the values too; give it the new object, so the next render shows it (audit F46)
    this.#field?.setValues(values);
  }

  /**
   * Get the form values: the object given to setValues(), kept up to date while the user
   * types and adds or removes group rows (V-9). It is the same object, not a copy.
   * @return {object}
   */
  getValues() {
    return this.#values;
  }

  /**
   * Advanced option to add view and form data
   * @param {mixed} key  The view key/name or object form StratoxItem instance
   * @param {object} data Pass data to view
   */
  add(key, data) {
    if (key instanceof StratoxItem) {
      this.#components[key.getName()] = key;
    } else {
      this.#components[key] = data;
    }
    return this;
  }

  /**
   * Get DOM element
   * @return {StratoxDom}
   */
  getElement() {
    // A selector and a single element both become a list, so html() can loop over it (audit F39)
    const isList = typeof this.#elem?.forEach === 'function';
    if (typeof this.#elem === 'string' || (this.#elem && !isList)) {
      this.#elem = this.setSelector(this.#elem);
    }
    return this.#elem;
  }

  /**
   * Get current view count
   * @return {number}
   */
  getViewCount() {
    return countersOf(this.#app).renders;
  }

  /**
   * Build the response: find every component, import the missing ones from the "directory"
   * config, and call `call` with the form builder once, when all of them are there (see execute())
   * @param  {callable} call
   * @return {Promise<void>} settles once every component has rendered (V-2)
   */
  async build(call) {
    const Handler = Stratox.#formHandlerOf(this.#app);

    this.#field = new Handler(this.#components, 'view', this.#app.getConfigs(), this, this.#app.container());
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
   * @return {Array<{ key: string, file: string, isFieldType?: boolean }>}
   */
  #findImports() {
    const imports = [];
    Object.entries(this.#components).forEach(([key, data]) => {
      if (data.compType === 'form') {
        this.#findFieldImports(data, imports);
        return;
      }
      if (this.#field.hasComponent(data.type)) {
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
   * @param  {object} field    A form item or a group child definition
   * @param  {Array<object>} imports  Added to; each type once
   * @return {void}
   */
  #findFieldImports(field, imports) {
    const { type } = field;
    const isKnown = this.#field.hasComponent(type) || imports.some((item) => item.key === type);
    if (typeof type === 'string' && type !== '' && !isKnown) {
      imports.push({ key: type, file: type, isFieldType: true });
    }
    if (typeof field.fields === 'object' && field.fields !== null) {
      Object.values(field.fields).forEach((child) => this.#findFieldImports(child, imports));
    }
  }

  /**
   * Import the module for a field type from the "directory" config. If it cannot be loaded,
   * only that field is left out: the error is logged and the rest of the form renders (audit F16).
   * @param  {string} type  The field type, e.g. "Card" for Card.js
   * @return {Promise<void>}
   */
  async #importFieldType(type) {
    try {
      await this.#importComponent(type, type);
    } catch (error) {
      console.error(`The field type "${type}" is not a field of the form handler, a registered component or a module in the "directory" config.`, error);
    }
  }

  /**
   * Import a component module from the "directory" config and register it under `key`
   * @param  {string} key   The view key, e.g. "Card#key"
   * @param  {string} file  The file name without ".js", e.g. "Card"
   * @return {Promise<void>}
   */
  async #importComponent(key, file) {
    let dir = this.#app.getConfigs('directory');
    if (!dir.endsWith('/')) dir += '/';
    const module = await import(/* @vite-ignore */ `${dir}${file}.js${this.#cacheParam()}`);
    Object.entries(module).forEach((entry) => {
      this.#app.setComponent(key, entry);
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
   * @param  {callable} call
   * @return {string} the response; empty until the components have rendered
   */
  execute(call) {
    // Already built: render again
    if (typeof this.#observer === 'object') {
      this.#observer.notify();
      return this.getResponse();
    }

    this.#prepareViews();
    this.#observer = new StratoxObserver(this.#components);
    this.#ready = this.build((field) => this.#startRendering(field, call));
    this.#ready.catch((error) => console.error(error));
    return this.getResponse();
  }

  /**
   * Render on every notify of the observer, and render now (see execute())
   * @param  {StratoxBuilder} field
   * @param  {callable} call  The callback of execute()
   * @return {void}
   */
  #startRendering(field, call) {
    // A render that this render triggers itself, from done or a block, is skipped
    let isRendering = false;
    this.#observer.factory(() => {
      if (isRendering) {
        return;
      }
      countersOf(this.#app).renders += 1;
      this.#clearHandlers();
      this.#response = field.get();
      isRendering = true;

      if (this.#elem && (typeof this.#response === 'string') && this.#response) {
        this.insertHtml();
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
    if (field.hasGroupEvents() && !this.startFormEvents(field)) {
      this.bindGroupEvents('body');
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
   * @return {Promise<void>}
   */
  ready() {
    return this.#ready.then(() => undefined);
  }

  onload(fn) {
    this.#onload = fn;
  }

  done(fn) {
    this.#done = fn;
  }

  /**
   * Start form events. This should either be called in execute callable or inside a view template
   * @param  {StratoxBuilder} field   An instance of StratoxBuilder
   * @return {void}
   */
  startFormEvents(field) {
    const inst = this;
    if (field.hasGroupEvents() && inst.#elem) {
      inst.bindGroupEvents(inst.#elem);
      return true;
    }
    return false;
  }

  /**
   * Bind grouped event to DOM
   * @param  {string} elem Element string query selector
   * @return {void}
   */
  bindGroupEvents(elem) {
    const inst = this;
    const bind = () => {
      inst.bindEvent(elem, 'input', (e, target) => {
        if (!inst.#ownsElement(target)) return;
        const key = target.dataset.name;
        const type = target.getAttribute('type');
        let value = (target.value ?? '');
        if (type === 'checkbox' && target.name.endsWith('[]')) {
          // A checkbox with several items keeps an array of its checked values (audit F40)
          const boxes = [...e.currentTarget.querySelectorAll('input[type="checkbox"]')];
          value = boxes
            .filter((box) => box.dataset.name === key && box.checked && inst.#ownsElement(box))
            .map((box) => box.value);
        } else if (type === 'checkbox' || type === 'radio') {
          value = target.checked ? value : 0;
        }
        inst.editFieldValue(key, value);
      });

      // One listener decides add or delete before anything renders: an update changes elements
      // in place (D-043), so a second listener could see the clicked button turned into another one
      inst.bindEvent(elem, 'click', '.wa-field-group-btn, .wa-field-group-delete-btn', (e, target) => {
        if (!inst.#ownsElement(target)) return;
        e.preventDefault();
        const key = target.dataset.name;
        const pos = parseInt(target.dataset.position, 10);
        if (target.classList.contains('wa-field-group-delete-btn')) {
          inst.deleteGroupField(key, pos);
        } else {
          inst.addGroupField(key, pos, target.classList.contains('after'));
        }
      });
    };
    // Bind now when the element is in the page, so the buttons work from the first render; else
    // after a tick, for code that inserts the output itself. Not through onload(), which is the
    // user's callback (audit F49).
    const elements = typeof elem === 'string' ? this.setSelector(elem) : elem;
    if ([...(elements ?? [])].some(Boolean)) {
      bind();
    } else {
      this.eventOnload(bind);
    }
  }

  /**
   * Is the element one of this form's? A form without a root element listens on body, so it only takes
   * elements inside its own marked containers: not other forms' fields, not other inputs on the page
   * (audit F42, F48). A form with a root element only hears its root; there an element marked by
   * another form is not this one's.
   * @param  {Element} element
   * @return {boolean}
   */
  #ownsElement(element) {
    const marked = element.closest('[data-stratox]');
    if (this.#formMarker) {
      return marked?.dataset.stratox === this.#formMarker;
    }
    return !marked;
  }

  /**
   * Prepare all views from data
   * @return {void}
   */
  #prepareViews() {
    const inst = this;
    if (Object.keys(this.#creator).length > 0) {
      Object.entries(this.#creator).forEach(([k, v]) => {
        // An item passed to a group's setFields renders inside the group only (audit F37)
        if (!v.inGroup) inst.add(v);
      });
    }
  }

  /**
   * This will load all block states when they are ready
   * @param  {object} field
   * @return {void}
   */
  #loadBlockStates(field) {
    let i;
    const inst = this;
    if (inst.#blockStates.length > 0) {
      for (i = 0; i < inst.#blockStates.length; i++) {
        inst.#blockStates[i].apply(inst, [field, inst.#observer]);
      }
    }
    inst.#blockStates = [];
  }

  /**
   * Traverse the values from jointName
   * @param  {object}   obj
   * @param  {Array}   keys
   * @param  {Function} fn   Used to make changes to value
   * @return {void}
   */
  modifyValue(obj, keys, fn) {
    let currentObj = obj;
    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i];
      if (currentObj[key] === undefined || typeof currentObj[key] !== 'object') {
        currentObj[key] = {};
      }
      currentObj = currentObj[key];
    }
    const lastKey = keys[keys.length - 1];
    fn(currentObj, lastKey);
  }

  /**
   * Create a grouped field
   * @param {string} key
   * @param {int} pos
   * @param {boolean} after (before (false) / after (true))
   */
  addGroupField(key, pos, after) {
    const inst = this;
    const nameArr = key.split(',');
    const values = this.#values;
    let position = pos;

    if (after) position += 1;
    this.modifyValue(values, nameArr, (obj, keyB) => {
      const newObj = obj;
      if (!inst.isArray(newObj[keyB])) newObj[keyB] = Object.values(newObj[keyB]);
      newObj[keyB].splice(position, 0, {});
    });

    this.#observer.notify();
    return values;
  }

  /**
   * Delete a grouped field
   * @param  {string} key
   * @param  {int} pos
   * @return {object}
   */
  deleteGroupField(key, pos) {
    const nameArr = key.split(',');
    const values = this.#values;

    this.modifyValue(values, nameArr, (obj, keyB) => {
      const newObj = obj;
      if (newObj[keyB].length > 1) {
        newObj[keyB].splice(pos, 1);
      }
    });

    this.#observer.notify();
    return values;
  }

  /**
   * Will save the value changes to field value object
   * @param  {string} key
   * @param  {object} value
   * @return {object}
   */
  editFieldValue(key, value) {
    const nameArr = Array.isArray(key) ? key : key.split(',');
    this.modifyValue(this.#values, nameArr, (obj, keyB) => {
      const newObj = obj;
      newObj[keyB] = value;
    });
    return this.#values;
  }

  /**
   * Insert HTML, will protect you from unintended DOM Propagation and
   * keep High performance even though DOM would be stuck in a 100000 loop!
   * @return {void}
   */
  insertHtml() {
    const inst = this;
    if (this.#isPropagationProtected() === false || !inst.#recentlyInserted) {
      inst.#recentlyInserted = true;
      inst.html(inst.#response);
    } else {
      // DOM Propagation protection
      // Will be triggered if same DOM el is trigger consequently
      if (inst.#insertTimer !== undefined) clearTimeout(inst.#insertTimer);
      inst.#insertTimer = setTimeout(() => {
        inst.#recentlyInserted = false;
        inst.html(inst.#response);
      }, 0);
    }
  }

  /**
   * Is DOM propagation protection on? Reads the config key "propagation", and the
   * misspelled "popegation" that older code uses. When both are set, "propagation" wins.
   * @return {boolean}
   */
  #isPropagationProtected() {
    return this.#app.getConfigs('propagation') ?? this.#app.getConfigs('popegation');
  }

  /**
   * Set selector/element
   * @param {object}
   */
  setSelector(elem) {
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
   * @param  {string} out
   * @return {void}
   */
  html(out) {
    const elements = this.getElement();
    if (!elements) {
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
  }

  /**
   * Easy to work with event handler
   * @param  {array|spread} argument
   * @return {void}
   */
  bindEvent(...args) {
    const [selector, event, elem, call] = args;
    const elements = typeof selector === 'string' ? this.setSelector(selector) : selector;
    const callback = typeof elem === 'function' ? elem : call;
    const target = typeof elem === 'string' ? elem : null;

    elements.forEach((item) => {
      if (item) {
        const el = item;
        const eventHandler = (e) => {
          let targetElem = e.target;
          if (target) targetElem = e.target.closest(target);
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
   * Check if is array
   * @param  {mixed}  item
   * @return {bool}
   */
  isArray(item) {
    return Array.isArray(item);
  }

  /**
   * Will pass on container
   * @param  {string} key
   * @param  {object} obj
   * @return {StratoxItem}
   */
  #initItemView(key, obj) {
    const inst = StratoxItem.view(key, obj);
    inst.setContainer(this.#container);
    return inst;
  }

  /**
   * Get cache parameter
   * @return {string}
   */
  #cacheParam() {
    // One timestamp per app, so a page load imports a module once per app (audit F17)
    return this.#app.getConfigs('cache') === false ? `?v=${countersOf(this.#app).timestamp}` : '';
  }

  /**
   * Return possible component setter
   * @param  {function|object} key
   * @return {object}
   */
  #getSetCompFromKey(key) {
    if (typeof key === 'object') {
      const keys = Object.keys(key);
      const func = key[keys[0]];
      return { name: `${func.name}#${keys[0]}`, func };
    }
    return { name: key.name, func: key };
  }

  /**
   * Has been deprecated and removed
   */
  static create(key, data, args) {
    console.error("The static create function was removed from the Stratox library in version 3.");
    return this;
  }
}
