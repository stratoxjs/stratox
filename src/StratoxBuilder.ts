/**
 * Stratox builder
 * Author: Daniel Ronkainen
 * Description:  A modern JavaScript template library that redefines how developers
 *               can effortlessly create dynamic views.
 * Copyright: Apache License 2.0
 */

import StratoxItem from './StratoxItem.js';
import { addHandler, renderComponent } from './StratoxHandlers.js';
import {
  html, raw, escape, SafeHtml,
} from './StratoxHtml.js';
import type {
  AppConfigs, AnyComponent, Component, ComponentArgs,
} from './StratoxApp.js';
import type StratoxContainer from './StratoxContainer.js';
import type Stratox from './Stratox.js';
import type { EventCallback } from './Stratox.js';

/**
 * A field definition: what form() and setFields() take, and what a StratoxItem gives with get().
 * Any other key is kept, so a custom template can read it from `data`.
 */
export interface FieldDefinition {
  /** A registered component or a field method of the form handler; a StratoxItem's default is "text" */
  type?: string;
  /** Replaces the key as the field name */
  name?: string;
  label?: string | number;
  description?: string | number;
  value?: unknown;
  /** Input attributes */
  attr?: Record<string, unknown>;
  /** Container attributes */
  conAttr?: Record<string, unknown>;
  /** { value: title } for select, radio and checkbox */
  items?: Record<string, unknown>;
  /** The child fields of a group */
  fields?: Record<string, FieldDefinition>;
  /** nestedNames and controls for a group; free for custom templates */
  config?: Record<string, unknown>;
  hasFields?: boolean;
  /** Props for a component used as a field */
  data?: Record<string, unknown>;
  /** Drives the required "*": length[0] > 0 or hasLength[1] > 0 */
  validate?: Record<string, unknown[]>;
  isLoading?: boolean;
  [key: string]: unknown;
}


// The icons of a group's add and delete buttons
const ADD_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="12" height="12" fill="none" stroke="currentcolor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"><path d="M16 2 L16 30 M2 16 L30 16" /></svg>';
const DELETE_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="12" height="12" fill="none" stroke="currentcolor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"><path d="M2 30 L30 2 M30 30 L2 2" /></svg>';

// The form markup's layout classes, used unless the app's "classes" config sets one (D-046).
// Classes the code depends on are written next to these, not here.
const DEFAULT_CLASSES: Record<string, string> = {
  field: 'mb-15',
  fieldWidth: 'w-full',
  message: 'message hide',
  description: 'description legend',
  radio: 'radio items small',
  checkbox: 'checkbox items small',
  itemTitle: 'title',
  submit: 'submit grow flex justify-end',
  group: 'mb-20',
  groupRow: 'group relative card-3 mb-15 rounded border border-primary',
  addBefore: 'inline-block pad top-0 left-1/2 -translate-x-2/4 -translate-y-2/4 absolute z-10',
  addAfter: 'inline-block pad bottom-0 left-1/2 -translate-x-2/4 translate-y-2/4 absolute z-10',
  delete: 'inline-block pad right-0 top-0 absolute z-10',
};

const DEFAULT_ICONS: Record<string, string> = {
  add: ADD_ICON,
  delete: DELETE_ICON,
};

export default class StratoxBuilder {
  // Field types are methods found by name, and withField() copies any definition key onto the builder
  [key: string]: unknown;

  json: Record<string, FieldDefinition>;

  value: unknown = '';

  label = '';

  description = '';

  values: Record<string, unknown> | null = null;

  name = '';

  nameJoin = '';

  nameSplit: string[] = [];

  index = 0;

  key: string;

  fields: Record<string, FieldDefinition> = {};

  attr: Record<string, unknown> = {};

  conAttr: Record<string, unknown> = {};

  formMarker: string | null = null; // Set for a form without a root element; container() writes it as data-stratox (audit F42)

  hasFields = true;

  config: Record<string, unknown> = {};

  configList: Record<string, unknown> = {};

  settings: Partial<AppConfigs> = {};

  data: FieldDefinition = {};

  containerInst: StratoxContainer;

  view: Stratox;

  #values: Record<string, unknown> = {};

  #helper: unknown;

  #hasGroupEvents = false;

  #styles: Record<string, string> = {};

  // The props of the component being built; setDefault() writes into them (D-058, audit F51)
  #props: Record<string, unknown> = {};

  constructor(
    json: Record<string, FieldDefinition>,
    key: string,
    settings: Partial<AppConfigs>,
    view: Stratox,
    container: StratoxContainer,
  ) {
    this.json = json;
    this.key = key;
    this.settings = settings;
    this.containerInst = container;
    this.view = view;
  }

  /**
   * The class for a part of the form markup: the app's "classes" config, or the default (D-046)
   * @param  key  e.g. "field", "message", "groupRow"
   */
  getClass(key: string): string {
    return this.settings?.classes?.[key] ?? DEFAULT_CLASSES[key] ?? '';
  }

  /**
   * The markup of a group button icon: the app's "icons" config, or the default (D-046)
   * @param  key  "add" or "delete"
   */
  #icon(key: string): string {
    return this.settings?.icons?.[key] ?? DEFAULT_ICONS[key];
  }

  /**
   * A class attribute value: the given classes joined, empty ones left out, escaped
   */
  classList(...classes: unknown[]): string {
    return this.escapeHtml(classes.filter((name) => typeof name === 'string' && name !== '').join(' '));
  }

  /**
   * Get a component registered in the view's app (D-042)
   */
  getComponent(key: string): AnyComponent | false {
    return this.view?.getApp().getComponent(key) ?? false;
  }

  /**
   * Check if component exists
   * @return true for a field method, the component for a component, otherwise false
   */
  hasComponent(key: string): boolean | AnyComponent {
    return ((typeof this[key] === 'function') || this.getComponent(key));
  }

  /**
   * Will help you create default field attributes that can be overwritable
   * @param  defArgs add defaults
   */
  getAttr(defArgs?: Record<string, unknown>): string {
    let args = defArgs;
    if (typeof args !== 'object') args = {};
    const objFor = Object.assign(args, this.attr);
    return this.getAttrStr(objFor);
  }

  /**
   * Will help you create default field attributes that can be overwritable
   * @param  attrObj  The attributes
   */
  getAttrStr(attrObj: Record<string, unknown>): string {
    // Escaped, so a quote in a value cannot end the attribute (audit F11).
    // false, null and undefined leave the attribute out; true writes it bare, e.g. disabled (audit F34)
    return Object.entries(attrObj)
      .filter(([, value]) => value !== false && value !== null && value !== undefined)
      .map(([key, value]) => ((value === true) ? ` ${key}` : ` ${key}="${this.escapeHtml(value)}"`))
      .join('');
  }

  /**
   * Escape a value for an HTML attribute or text: & " < >
   * Used for form values and attributes; custom templates can use it too.
   */
  escapeHtml(value: unknown): string {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  /**
   * This will make it posible for you to build manual forms in your views
   * @param fieldName
   * @param  args  The field definition
   * @return A new builder of the same class
   */
  withField(fieldName: string, args?: Record<string, unknown>): this {
    // The class of this builder, called without arguments
    const clone = new (this.constructor as new () => this)();
    // The field renders in this view, so it finds the components of the view's app (D-042)
    clone.view = this.view;
    const item = StratoxItem.form(fieldName, args);
    Object.assign(clone, item.get());
    return clone;
  }

  /**
   * Set form values
   * All sets except for value should be a new instance to keep immutability
   * @param values Global values field name (example: {name: "About us", permlink: "about-us"})
   */
  setValues(values: Record<string, unknown>): this {
    this.#values = values;
    return this;
  }

  /**
   * Is item iterable?
   */
  isIterable(item: unknown): boolean {
    if (item === null || item === undefined) return false;
    return (typeof (item as Record<symbol, unknown>)[Symbol.iterator] === 'function');
  }

  /**
   * Can be used to check if a item in fields "items" is checked/slected
   */
  isChecked(value: unknown): boolean {
    // Item keys are always strings, so values are compared as text: 1 checks the item "1" (audit F33)
    if (Array.isArray(this.value)) {
      return this.value.map(String).includes(String(value));
    }
    return (String(this.value) === String(value));
  }

  /**
   * Get a unique field ID you could use if you want for whatever (e.g. element ID)
   */
  getFieldID(): string {
    return `wa-fi-${this.key}-${this.index}`;
  }

  /**
   * Check if has grouped events
   */
  hasGroupEvents(): boolean {
    return this.#hasGroupEvents;
  }

  /**
   * Check if view has extended field views
   */
  hasExtendedField(): boolean {
    return (typeof this.data.fields === 'object' && this.hasFields === false);
  }

  /**
   * Used to create group fields
   * @param  callback   Gets the HTML of each row and its [index, value] entry
   * @param  builder    Not used
   */
  groupFactory(callback: (rowHtml: string, entry: [string, unknown]) => string | void, builder?: unknown): string {
    this.#hasGroupEvents = true;

    // Rendering a row's fields replaces the builder's field state with theirs (see #loadField()),
    // so read the group's own state first
    const groupName = this.nameJoin;
    const groupFields = { ...this.fields };
    const rowCount = this.getValueLength(1);
    const { config } = this;

    if (!Array.isArray(this.value)) {
      this.value = Array('');
    }

    // An array now; assigning does not narrow a property typed unknown
    return Object.entries(this.value as unknown[])
      .map((entry, rowIndex) => {
        // The index counts on over the fields of the rows before this one
        const buttonData = `data-name="${groupName}" data-key="${this.key}" data-index="${this.index}" data-position="${rowIndex}"`;
        const nestedNames = (config.nestedNames === true);
        let row = '';

        if (config.controls === true) {
          row += `<div class="${this.classList(this.getClass('groupRow'))}" data-length="${rowCount}">`;
          if (rowCount > 1) {
            row += `<a class="${this.classList('wa-field-group-delete-btn form-group-icon', this.getClass('delete'))}" ${buttonData} href="#">${this.#icon('delete')}</a>`;
          }
          row += `<a class="${this.classList('wa-field-group-btn form-group-icon before', this.getClass('addBefore'))}" ${buttonData} href="#">${this.#icon('add')}</a>`;
        }

        Object.entries(groupFields).forEach(([key, field]) => {
          // A child's own name replaces its key, but keeps the row path (audit F36)
          const hasOwnName = (typeof field?.name === 'string');
          const childName = hasOwnName ? field.name! : key;
          const fieldKey = nestedNames ? `${groupName},${rowIndex},${childName}` : childName;
          const definition = (nestedNames && hasOwnName) ? { ...field, name: fieldKey } : field;
          row += this.#html({ [fieldKey]: definition }, true);
        });

        if (config.controls === true) {
          row += `<a class="${this.classList('wa-field-group-btn form-group-icon after', this.getClass('addAfter'))}" ${buttonData} href="#">${this.#icon('add')}</a>`;
          row += '</div>';
        }
        return callback(row, entry);
      })
      .join('');
  }

  /**
   * Build and get all form compontent
   */
  getFields(): string {
    let out = '';
    this.groupFactory((rowHtml) => {
      out += rowHtml;
    });
    return out;
  }

  /**
   * Get a field
   * @param  name The field name
   * @param  type The Expected field type
   * @param  data The field data e.g. label, attributes
   * @return The field's item; it renders as the view's HTML
   */
  getField(name: string, type: string, data?: Record<string, unknown>): StratoxItem {
    return this.view.getField(name, type, data);
  }

  /**
   * Get field html code
   */
  get(): string {
    // Count from 0 on every render, so a field keeps its id and data-index across updates (audit F31)
    this.index = 0;
    return this.#html(this.json);
  }

  /**
   * Check and get of validate item exists
   */
  getValidateItem(key: string): unknown[] | false {
    if (this.data && this.data.validate && this.data.validate[key]) {
      return this.data.validate[key];
    }
    return false;
  }

  /**
   * Return and validation, if exists else return false (This method will change)
   * @param  key    validation key
   * @param  argKey compare validation argumnet
   */
  getValidation(key: string, argKey: number): unknown {
    const validation = this.getValidateItem(key);
    return (validation && validation[argKey] !== undefined) ? validation[argKey] : false;
  }

  /**
   * Used mainly to calculate number of custom fields that is grouped
   * @param  minVal change return min number
   */
  getValueLength(minVal?: number): number {
    let length = 0;
    if (this.value && Array.isArray(this.value)) length = this.value.length;
    if (typeof minVal === 'number' && length <= minVal) length = minVal;
    return length;
  }

  /**
   * Generate HTML
   * @param fields
   * @param  nested  True for the fields of a group row; the styles are then left to the outer call
   */
  #html(fields: Record<string, FieldDefinition>, nested = false): string {
    let build = '';
    if (fields) {
      Object.entries(fields).forEach(([key, data]) => {
        this.#loadField(key, data);
        build += this.#build();
      });

      // Only the outer call writes the style block, so a group does not repeat it (audit F18)
      const styleEntries = Object.entries(this.#styles);
      if (styleEntries.length && !nested) {
        build += '<style>';
        Object.entries(this.#styles).forEach(([, value]) => {
          build += value;
        });
        build += '</style>';
      }
    }
    return build;
  }

  /**
   * Make the builder hold the field to render next. One builder renders every field, so its
   * public field state (data, name, value, label, description, attr, conAttr, fields, config,
   * hasFields, nameJoin, nameSplit) always belongs to the current field. Field methods read it
   * through `this`, synchronously: a group's children replace it (see groupFactory()).
   * @param  key   The field key; data.name replaces it
   * @param  data  The field definition or StratoxItem
   */
  #loadField(key: string, data: FieldDefinition): void {
    this.data = data;
    this.name = (typeof this.data?.name === 'string') ? this.data.name : key;
    // The setters accept numbers, so numbers render as text too (audit F21)
    this.value = this.#textOrEmpty(this.data.value);
    this.label = this.#textOrEmpty(this.data.label);
    this.description = this.#textOrEmpty(this.data.description);
    // A copy, so data-name below does not end up in the caller's definition (audit F47)
    this.attr = (typeof this.data.attr === 'object') ? { ...this.data.attr } : {};
    // A copy, so the container's classes do not end up in the caller's definition (audit F50)
    this.conAttr = (typeof this.data.conAttr === 'object') ? { ...this.data.conAttr } : {};
    this.fields = (typeof this.data.fields === 'object') ? this.data.fields : {};
    this.config = (typeof this.data.config === 'object') ? this.data.config : {};
    this.hasFields = (typeof this.data.hasFields === 'boolean') ? this.data.hasFields : false;

    Object.assign(this.configList, this.config);
    this.#buildFieldNames();
    this.attr['data-name'] = this.nameJoin;
    // A value from setValues() replaces the field's own value
    this.#padFieldValues();
  }

  /**
   * Render the current field (see #loadField()) with its component or field method
   */
  #build(): string {
    // A definition without a type looks up "undefined", finds nothing and logs the error below
    const fn = this.getComponent(this.data.type!);
    let out;
    if ((typeof this[this.data.type!] === 'function') || fn) {
      const helper = this.#getHelper();
      if (typeof fn === 'function') {
        const args = this.#componentArgs(helper);
        // view.on() in the component calls back for this component only (D-064)
        const rendering = { props: args.props, item: this.data };
        // Called with the props as they are, whatever the component's own props type says
        out = this.#componentMarkup(renderComponent(this.view, rendering, () => (fn as Component).call(this.view, args)));
      } else {
        out = this.#getField(this.data.type!);
      }
      this.index++;
      return (out || '');
    }
    // Log it, but keep the view updating (audit F16)
    console.error(`The component/view named "${this.data.type}" does not exist.`);
    return '';
  }

  /**
   * A string as it is, a number as text, anything else as an empty string
   */
  #textOrEmpty(value: unknown): string {
    if (typeof value === 'string') return value;
    if (typeof value === 'number') return String(value);
    return '';
  }

  /**
   * The one argument every component gets (V-3, D-041). The source is never read (audit F4).
   * @param  helper  The helper handler's result
   */
  #componentArgs(helper: unknown): ComponentArgs {
    // Read now: when update() is called later, the builder holds another field (audit F44)
    const ownName = this.name;
    // A definition without data gets new props; kept, so setDefault() adds to the same object (audit F51)
    this.#props = this.data.data ?? {};
    return {
      // Services first, so a service cannot replace a built-in argument (audit F19)
      ...this.containerInst.list(),
      props: this.#props,
      services: this.containerInst,
      helper,
      context: this,
      update: (...updArgs: [keyOrData?: string | object, data?: object]) => {
        if (typeof updArgs[0] === 'object') {
          // update(data): a second argument is passed on too, and Stratox ignores it
          (this.view.update as (...args: unknown[]) => void)(ownName, ...updArgs);
        } else {
          // update(key, data): the first argument is not an object here
          (this.view.update as (...args: unknown[]) => void)(...updArgs);
        }
      },
      view: this.view,
      html,
      raw,
      escape,
    };
  }

  /**
   * What a component returned, as HTML. Markup must come from html`...` or raw(); a plain string
   * is text, so it is escaped (D-030). Nothing, null and false give nothing.
   */
  #componentMarkup(output: unknown): string {
    if (output instanceof SafeHtml) return output.toString();
    if (!output) return '';
    return escape(output);
  }

  /**
   * Get Field
   */
  #getField(fieldType: string): string {
    const helper = this.#getHelper();
    return (this[fieldType] as (helper: unknown) => string)(helper);
  }

  /**
   * Get helper
   */
  #getHelper(): unknown {
    if (!this.#helper) {
      this.#helper = this.view.getConfig('handlers').helper;
      if (typeof this.#helper === 'function') this.#helper = this.#helper(this);
    }
    return this.#helper;
  }

  /**
   * Will pad empty field values win en empty string value
   */
  #padFieldValues(): Record<string, unknown> {
    if (this.values) this.#values = this.values;
    const { nameSplit } = this;
    const lastIndex = (nameSplit.length - 1);
    const last = nameSplit[lastIndex];
    let key: string;
    let valueObj = this.#values;

    if (!valueObj) valueObj = {};

    for (let i = 0; i < lastIndex; i++) {
      key = nameSplit[i];
      if (valueObj[key] !== undefined) valueObj = valueObj[key] as Record<string, unknown>;
    }

    if (valueObj[last] !== undefined) {
      // null, such as an empty column from a server, renders as an empty value (audit F29)
      this.value = (valueObj[last] === null) ? '' : valueObj[last];
    } else {
      const isNested = Object.entries(this.fields).length;
      if (isNested > 0) {
        valueObj[last] = [{}];
      } else {
        if (typeof valueObj[last] !== 'object') valueObj = {};
        valueObj[last] = '';
        if (!this.value) this.value = '';
      }
    }

    return valueObj;
  }

  /**
   * Build fiels names
   */
  #buildFieldNames(): void {
    this.nameJoin = this.name;
    const nameSplit = this.name.split(',');
    let newName = '';
    this.nameSplit = this.name.split(',');
    if (nameSplit.length > 1) {
      // There are at least two parts here
      newName = nameSplit.shift()!;
      for (let i = 0; i < nameSplit.length; i++) {
        newName += `[${nameSplit[i]}]`;
      }
      this.name = newName;
    }
  }

  /**
   * Add defaults to the props of the component being built: only the keys it does not have
   */
  setDefault(defaultArg: Record<string, unknown>): void {
    // typeof null is "object", so null needs its own check (audit F38)
    if (typeof defaultArg !== 'object' || defaultArg === null) {
      throw new Error('The first argument of the Stratox builder "setDefault" must be an object!');
    }
    Object.entries(defaultArg).forEach(([key]) => {
      if (!(key in this.#props)) {
        this.#props[key] = defaultArg[key];
      }
    });
  }

  /**
   * Check if loading
   */
  isLoading(): boolean {
    return (this.data?.isLoading === true);
  }

  /**
   * Set loading to true or false
   */
  setLoading(bool: boolean): void {
    this.data.isLoading = bool;
  }

  /**
   * Bind an event to the component or field being rendered, for an inline attribute:
   * onclick="${context.bind(fn)}". The callback is the same as view.bind()'s (D-044).
   * @param  fn      (props, view, item, event), this is the view
   * @param  update  false: do not render again; a view name: that view's data
   * @return the inline call
   */
  bind(fn: EventCallback, update?: boolean | string): string {
    const { view } = this;
    const viewName = (typeof update === 'string') ? StratoxItem.getViewName(update) : this.name;

    // Registered with the view, so it is replaced on the view's next render (audit F10)
    return addHandler(view, (event) => {
      event.preventDefault();
      const call = (data: Record<string, unknown>, item: StratoxItem) => fn.apply(view, [data, view, item, event]);
      if (update === false) {
        view.updateAll((data, item) => {
          if (item?.getName?.() === viewName) call(data, item);
        }, false);
      } else {
        view.update(viewName, call);
      }
    });
  }

  /**
   * A light weight css component builder
   * @param  cssStyles  { selector: { property: value } }; camelCase properties become kebab-case
   * @param  key Add a identifier so that it can trigger on duplicate component names
   */
  addStyles(cssStyles: Record<string, Record<string, unknown>>, key?: string): void {
    if (!cssStyles || typeof cssStyles !== 'object') {
      throw new Error('Argument 1 in styles needs to be a non-null object!');
    }

    const styleId = this.#styleId(key);

    if (!this.#styles?.[styleId]) {
      let styleStr = '';
      Object.entries(cssStyles).forEach(([selector, properties]) => {
        let propertiesStr = '';
        Object.entries(properties).forEach(([property, value]) => {
          propertiesStr += `${this.#camelToKebabCase(property)}: ${value}; `;
        });
        styleStr += `${selector} { ${propertiesStr}} `;
      });
      this.#styles[styleId] = styleStr;
    }
  }

  /**
   * Clear added styles from view
   * @param  key Add a identifier so that it can trigger on duplicate component names
   */
  clearStyles(key?: string): void {
    const styleId = this.#styleId(key);

    if (this.#styles?.[styleId]) {
      delete this.#styles[styleId];
    }
  }

  /**
   * The id of a component's styles. It comes from the component type, not the field name:
   * in a group the name holds the row path, so every row would add the styles again (audit F18).
   * @param  key  Optional identifier from addStyles or clearStyles
   */
  #styleId(key?: string): string {
    const styledKey = key ? `${key}-` : '';
    const component = String(this.data?.type ?? this.name);
    return `styled-${styledKey}${component.split('#', 1)[0].toLowerCase()}-component`;
  }

  /**
   * Camel case to kebab case helper function
   */
  #camelToKebabCase(str: string): string {
    return str.replace(/[A-Z]/g, (match) => `-${match.toLowerCase()}`);
  }
}
