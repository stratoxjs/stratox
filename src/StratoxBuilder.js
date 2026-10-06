/**
 * Stratox builder
 * Author: Daniel Ronkainen
 * Description:  A modern JavaScript template library that redefines how developers
 *               can effortlessly create dynamic views.
 * Copyright: Apache License 2.0
 */

import StratoxItem from './StratoxItem.js';
import { addHandler } from './StratoxHandlers.js';
import {
  html, raw, escape, SafeHtml,
} from './StratoxHtml.js';

// The icons of a group's add and delete buttons
const ADD_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="12" height="12" fill="none" stroke="currentcolor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"><path d="M16 2 L16 30 M2 16 L30 16" /></svg>';
const DELETE_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="12" height="12" fill="none" stroke="currentcolor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"><path d="M2 30 L30 2 M30 30 L2 2" /></svg>';

export default class StratoxBuilder {
  static factory = {};

  // Components already warned about their positional arguments: one warning each (D-040)
  static #warnedPositional = new WeakSet();

  static funcIndex = 0;

  json;

  value = '';

  label = '';

  description = '';

  values = null;

  name = '';

  nameJoin = '';

  nameSplit = [];

  index = 0;

  key;

  fields = {};

  attr = {};

  conAttr = {};

  formMarker = null; // Set for a form without a root element; container() writes it as data-stratox (audit F42)

  hasFields = true;

  config = {};

  configList = {};

  settings = {};

  data = {};

  containerInst;

  view;

  #values = {};

  #helper;

  #hasGroupEvents = false;

  #styles = {};

  constructor(json, key, settings, view, container) {
    this.json = json;
    this.key = key;
    this.settings = settings;
    this.containerInst = container;
    this.view = view;
  }

  /**
   * Create a new component
   * @param {string}   key component name/key
   * @param {callable} fn
   */
  static setComponent(key, fn) {
    const callable = (typeof fn === 'function') ? fn : ((fn?.length === 2 && typeof fn[1] === 'function') ? fn[1] : false)
    if (typeof callable !== 'function') {
      throw new Error('The argument 2 in @setComponent has to be a callable');
    }
    this.factory[key] = callable;
  }

  /**
   * Get template
   * @param  {string} key
   * @return {callable|false}
   */
  getComponent(key) {
    return (StratoxBuilder.factory[key]) ? StratoxBuilder.factory[key] : false;
  }

  /**
   * Check if component exists
   * @param  {string}  key
   * @return {Boolean}
   */
  hasComponent(key) {
    return ((typeof this[key] === 'function') || this.getComponent(key));
  }

  /**
   * Will help you create default field attributes that can be overwritable
   * @param  {object} defArgs add defaults
   * @return {string}
   */
  getAttr(defArgs) {
    let args = defArgs;
    if (typeof args !== 'object') args = {};
    const objFor = Object.assign(args, this.attr);
    return this.getAttrStr(objFor);
  }

  /**
   * Will help you create default field attributes that can be overwritable
   * @param  {object} defArgs add defaults
   * @return {string}
   */
  getAttrStr(attrObj) {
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
   * @param  {mixed} value
   * @return {string}
   */
  escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  /**
   * This will make it posible for you to build manual forms in your views
   * @param  {string} fieldName
   * @param  {object} args
   * @return {static}
   */
  withField(fieldName, args) {
    const clone = new this.constructor();
    const item = StratoxItem.form(fieldName, args);
    Object.assign(clone, item.get());
    return clone;
  }

  /**
   * Set form values
   * All sets except for value should be a new instance to keep immutability
   * @param object Global values field name (example: {name: "About us", permlink: "about-us"})
   */
  setValues(values) {
    this.#values = values;
    return this;
  }

  /**
   * Is item iterable?
   * @param  array  item array?
   * @return bool
   */
  isIterable(item) {
    if (item === null || item === undefined) return false;
    return (typeof item[Symbol.iterator] === 'function');
  }

  /**
   * Can be used to check if a item in fields "items" is checked/slected
   * @param  {mixed}  value
   * @return {Boolean}
   */
  isChecked(value) {
    // Item keys are always strings, so values are compared as text: 1 checks the item "1" (audit F33)
    if (this.view.isArray(this.value)) {
      return this.value.map(String).includes(String(value));
    }
    return (String(this.value) === String(value));
  }

  /**
   * Get a unique field ID you could use if you want for whatever (e.g. element ID)
   * @return {string}
   */
  getFieldID() {
    return `wa-fi-${this.key}-${this.index}`;
  }

  /**
   * Check if has grouped events
   * @return {Boolean}
   */
  hasGroupEvents() {
    return this.#hasGroupEvents;
  }

  /**
   * Check if view has extended field views
   * @return {Boolean}
   */
  hasExtendedField() {
    return (typeof this.data.fields === 'object' && this.hasFields === false);
  }

  /**
   * Used to create group fields
   * @param  {Function} callback   Gets the HTML of each row and its [index, value] entry
   * @return {string}
   */
  groupFactory(callback, builder) {
    this.#hasGroupEvents = true;

    // Rendering a row's fields replaces the builder's field state with theirs (see #loadField()),
    // so read the group's own state first
    const groupName = this.nameJoin;
    const groupFields = { ...this.fields };
    const rowCount = this.getValueLength(1);
    const { config } = this;

    if (!this.view.isArray(this.value)) {
      this.value = Array('');
    }

    return Object.entries(this.value)
      .map((entry, rowIndex) => {
        // The index counts on over the fields of the rows before this one
        const buttonData = `data-name="${groupName}" data-key="${this.key}" data-index="${this.index}" data-position="${rowIndex}"`;
        const nestedNames = (config.nestedNames === true);
        let row = '';

        if (config.controls === true) {
          row += `<div class="group relative card-3 mb-15 rounded border border-primary" data-length="${rowCount}">`;
          if (rowCount > 1) {
            row += `<a class="wa-field-group-delete-btn form-group-icon inline-block pad right-0 top-0 absolute z-10" ${buttonData} href="#">${DELETE_ICON}</a>`;
          }
          row += `<a class="wa-field-group-btn form-group-icon before inline-block pad top-0 left-1/2 -translate-x-2/4 -translate-y-2/4 absolute z-10" ${buttonData} href="#">${ADD_ICON}</a>`;
        }

        Object.entries(groupFields).forEach(([key, field]) => {
          // A child's own name replaces its key, but keeps the row path (audit F36)
          const hasOwnName = (typeof field?.name === 'string');
          const childName = hasOwnName ? field.name : key;
          const fieldKey = nestedNames ? `${groupName},${rowIndex},${childName}` : childName;
          const definition = (nestedNames && hasOwnName) ? { ...field, name: fieldKey } : field;
          row += this.#html({ [fieldKey]: definition }, true);
        });

        if (config.controls === true) {
          row += `<a class="wa-field-group-btn form-group-icon after inline-block pad bottom-0 left-1/2 -translate-x-2/4 translate-y-2/4 absolute z-10" ${buttonData} href="#">${ADD_ICON}</a>`;
          row += '</div>';
        }
        return callback(row, entry);
      })
      .join('');
  }

  /**
   * Build and get all form compontent
   * @return {string}
   */
  getFields() {
    let out = '';
    this.groupFactory((o, val) => {
      out += o;
    });
    return out;
  }

  /**
   * Get a field
   * @param  {string} name The field name
   * @param  {string} type The Expected field type
   * @param  {object} data The field data e.g. label, attributes
   * @return {StratoxItem|string}      Get the field html
   */
  getField(name, type, data) {
    return this.view.getField(name, type, data);
  }

  /**
   * Get field html code
   * @param  {object} values can set values here if you want
   * @return {string}
   */
  get() {
    // Count from 0 on every render, so a field keeps its id and data-index across updates (audit F31)
    this.index = 0;
    return this.#html(this.json);
  }

  /**
   * Check and get of validate item exists
   * @param  {string} key
   * @return {object}
   */
  getValidateItem(key) {
    if (this.data && this.data.validate && this.data.validate[key]) {
      return this.data.validate[key];
    }
    return false;
  }

  /**
   * Return and validation, if exists else return false (This method will change)
   * @param  {string} key    validation key
   * @param  {mixed} argKey compare validation argumnet
   * @return {string|bool}
   */
  getValidation(key, argKey) {
    const vl = this.getValidateItem(key);
    return (vl && vl[argKey] !== undefined) ? vl[argKey] : false;
  }

  /**
   * Used mainly to calculate number of custom fields that is grouped
   * @param  {int} minVal change return min number
   * @return {int}
   */
  getValueLength(minVal) {
    let length = 0;
    if (this.value && this.view.isArray(this.value)) length = this.value.length;
    if (typeof minVal === 'number' && length <= minVal) length = minVal;
    return length;
  }

  /**
   * Generate HTML
   * @param  {object}  fields
   * @param  {boolean} nested  True for the fields of a group row; the styles are then left to the outer call
   * @return {string}
   */
  #html(fields, nested = false) {
    let build = '';
    if (fields) {
      Object.entries(fields).forEach(([key, data]) => {
        this.#loadField(key, data);
        build += this.#build();
      });

      // Only the outer call writes the style block, so a group does not repeat it (audit F18)
      const styleEntries = Object.entries(this.#styles);
      if (styleEntries.length && !nested) {
        build += '<style type="text/css">';
        Object.entries(this.#styles).forEach(([key, value]) => {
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
   * @param  {string} key   The field key; data.name replaces it
   * @param  {object} data  The field definition or StratoxItem
   * @return {void}
   */
  #loadField(key, data) {
    this.data = data;
    this.name = (typeof this.data?.name === 'string') ? this.data.name : key;
    // The setters accept numbers, so numbers render as text too (audit F21)
    this.value = this.#textOrEmpty(this.data.value);
    this.label = this.#textOrEmpty(this.data.label);
    this.description = this.#textOrEmpty(this.data.description);
    // A copy, so data-name below does not end up in the caller's definition (audit F47)
    this.attr = (typeof this.data.attr === 'object') ? { ...this.data.attr } : {};
    this.conAttr = (typeof this.data.conAttr === 'object') ? this.data.conAttr : {};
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
   * @return {string}
   */
  #build() {
    const fn = this.getComponent(this.data.type);
    let out;
    if ((typeof this[this.data.type] === 'function') || fn) {
      const helper = this.#getHelper();
      if (typeof fn === 'function') {
        out = this.#componentMarkup(fn.apply(this.view, this.#componentArgs(fn, helper)));
      } else {
        out = this.#getField(this.data.type);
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
   * @param  {mixed} value
   * @return {string}
   */
  #textOrEmpty(value) {
    if (typeof value === 'string') return value;
    if (typeof value === 'number') return String(value);
    return '';
  }

  /**
   * The arguments for a component: one object (V-3). The source is never read (audit F4).
   * A component that declares two or more parameters gets the old positional arguments
   * (props, container, helper, builder) and one deprecation warning (D-040).
   * @param  {function} fn      The component
   * @param  {mixed}    helper  The helper handler's result
   * @return {Array} the arguments for fn.apply
   */
  #componentArgs(fn, helper) {
    const props = this.data.data ?? {};
    if (fn.length > 1) {
      if (!StratoxBuilder.#warnedPositional.has(fn)) {
        StratoxBuilder.#warnedPositional.add(fn);
        console.warn(`Stratox: the component "${fn.name}" takes positional arguments (props, container, helper, builder). They are deprecated and will be removed; take one object instead: ({ props, services, helper, context }).`);
      }
      return [props, this.containerInst, helper, this];
    }
    // Read now: when update() is called later, the builder holds another field (audit F44)
    const ownName = this.name;
    return [{
      // Services first, so a service cannot replace a built-in argument (audit F19)
      ...this.containerInst.list(),
      props,
      services: this.containerInst,
      helper,
      context: this,
      update: (...updArgs) => {
        if (typeof updArgs[0] === 'object') {
          this.view.update(ownName, ...updArgs);
        } else {
          this.view.update(...updArgs);
        }
      },
      view: this.view,
      html,
      raw,
      escape,
    }];
  }

  /**
   * What a component returned, as HTML. Markup must come from html`...` or raw(); a plain string
   * is text, so it is escaped (D-030). Nothing, null and false give nothing.
   * @param  {mixed} output
   * @return {string}
   */
  #componentMarkup(output) {
    if (output instanceof SafeHtml) return output.toString();
    if (!output) return '';
    return escape(output);
  }

  /**
   * Get Field
   * @param  {string} fieldType
   * @return {string}
   */
  #getField(fieldType) {
    const helper = this.#getHelper();
    return this[fieldType](helper);
  }

  /**
   * Get helper
   * @return {mixed}
   */
  #getHelper() {
    if (!this.#helper) {
      this.#helper = this.view.getConfig('handlers').helper;
      if (typeof this.#helper === 'function') this.#helper = this.#helper(this);
    }
    return this.#helper;
  }

  /**
   * Will pad empty field values win en empty string value
   * @return {object}
   */
  #padFieldValues() {
    if (this.values) this.#values = this.values;
    const inst = this;
    const hasAVal = false;
    const { nameSplit } = this; const li = (nameSplit.length - 1);
    const last = nameSplit[li];
    let key;
    let valueObj = this.#values;

    if (!valueObj) valueObj = {};

    for (let i = 0; i < li; i++) {
      key = nameSplit[i];
      if (valueObj[key] !== undefined) valueObj = valueObj[key];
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
   * @return {void}
   */
  #buildFieldNames() {
    this.nameJoin = this.name;
    const nameSplit = this.name.split(',');
    let newName = '';
    this.nameSplit = this.name.split(',');
    if (nameSplit.length > 1) {
      newName = nameSplit.shift();
      for (let i = 0; i < nameSplit.length; i++) {
        newName += `[${nameSplit[i]}]`;
      }
      this.name = newName;
    }
  }

  /**
   * Set default data/props values
   * @param {object} defaultArg
   */
  setDefault(defaultArg) {
    // typeof null is "object", so null needs its own check (audit F38)
    if (typeof defaultArg !== 'object' || defaultArg === null) {
      throw new Error('The first argument of the Stratox builder "setDefault" must be an object!');
    }
    Object.entries(defaultArg).forEach(([key, row]) => {
      if (!(key in this.data.data)) {
        this.data.data[key] = defaultArg[key];
      }
    });
  }

  /**
   * Check if loading
   * @return {Boolean}
   */
  isLoading() {
    return (this.data?.isLoading === true);
  }

  /**
   * Set loading to true or false
   * @param {Boolean} bool
   */
  setLoading(bool) {
    this.data.isLoading = bool;
  }

  /**
   * Bind a event to a click function
   * @param  {Function} fn event callable
   * @return {string}      string handler
   */
  bind(fn, update) {
    const inst = this;
    const { view } = this;
    const viewName = (typeof update === 'string') ? StratoxItem.getViewName(update) : this.name;

    StratoxBuilder.funcIndex++;
    // Registered with the view, so it is replaced on the view's next render (audit F10)
    return addHandler(view, (event) => {
      event.preventDefault();
      if (update === undefined || update) {
        view.update(viewName, (data, component) => {
          fn.apply(inst, [event, data, viewName]);
        });
      } else {
        fn.apply(inst, [event, {}, viewName]);
      }
    });
  }

  /**
   * A light weight css component builder
   * @param  {object} cssStyles
   * @param  {string} key Add a identifier so that it can trigger on duplicate component names
   * @return {void}
   */
  addStyles(cssStyles, key) {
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
   * @param  {string} key Add a identifier so that it can trigger on duplicate component names
   * @return {void}
   */
  clearStyles(key) {
    const styleId = this.#styleId(key);

    if (this.#styles?.[styleId]) {
      delete this.#styles[styleId];
    }
  }

  /**
   * The id of a component's styles. It comes from the component type, not the field name:
   * in a group the name holds the row path, so every row would add the styles again (audit F18).
   * @param  {string} key  Optional identifier from addStyles or clearStyles
   * @return {string}
   */
  #styleId(key) {
    const styledKey = key ? `${key}-` : '';
    const component = String(this.data?.type ?? this.name);
    return `styled-${styledKey}${component.split('#', 1)[0].toLowerCase()}-component`;
  }

  /**
   * Camel case to kebab case helper function
   * @param  {string} str
   * @return {string}
   */
  #camelToKebabCase(str) {
    return str.replace(/[A-Z]/g, (match) => `-${match.toLowerCase()}`);
  }
}
