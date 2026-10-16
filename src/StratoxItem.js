import StratoxContainer from './StratoxContainer.js';

export default class StratoxItem {
  compType = '';

  #container;

  type = '';

  label = '';

  description = '';

  name = '';

  attr = {};

  config = {};

  fields = {};

  items = {};

  value = '';

  hasFields = false;

  isLoading = false;

  inGroup = false; // Set by setFields: the item renders inside a group, not on its own (audit F37)

  data = {}; // Merge all values to data

  constructor(type) {
    if (typeof type !== 'string' && typeof type !== 'number') throw new Error(`Argumnent 1: The type/key component name should be a string value and not (${typeof type}).`);
    this.type = type;
  }

  /**
   * Start creating a form item
   * @param  {string} name
   * @param  {object} data
   * @return {self}
   */
  static form(name, data) {
    const item = new StratoxItem(name);
    item.compType = 'form';
    item.setType('text');
    item.setName(name);
    return item.merge(data);
  }

  /**
   * Start creating a view item
   * @param  {string} key
   * @param  {object} data
   * @return {self}
   */
  static view(key, data) {
    if (typeof data !== 'object' || data === null) throw new Error('Argumnent 2 (view object data): In StratoxItem.view is required and should be an object');
    const newKey = StratoxItem.getViewName(key);
    const item = new StratoxItem(newKey);
    item.compType = 'view';
    item.setData(data);
    item.setName(newKey);
    return item;
  }

  /**
   * Get form data
   * @param  {string|number} type
   * @param  {object} data
   * @return {object}
   */
  static fromData(type, data) {
    const item = new StratoxItem(type);
    return item.merge(data);
  }

  /**
   * Every view name should be created with this
   * @param  {string} name
   * @return {string}
   */
  static getViewName(name) {
    // A numeric key is allowed, like in the constructor (audit F26)
    let newName = String(name);
    if (newName.indexOf('#') < 0) {
      newName += '#defualt';
    }
    return newName;
  }

  setLoading(bool) {
    this.isLoading = bool;
  }

  /**
   * Get container
   * @param {StratoxContainer} container
   */
  setContainer(container) {
    if (!(container instanceof StratoxContainer)) throw new Error('Must be an intsance of StratoxContainer');
    this.#container = container;
  }

  /**
   * Get field type
   * @return {string}
   */
  getType() {
    return this.type;
  }

  /**
   * Get field name
   * @return {string}
   */
  getName() {
    return this.name;
  }

  /**
   * Get component type (view or form)
   * @return {string}
   */
  getCompType() {
    return this.compType;
  }

  /**
   * Set field label
   * @param {string} str
   */
  setLabel(str) {
    if (typeof str !== 'string' && typeof str !== 'number') throw new Error('Argumnent 1: Is not a string or number');
    this.label = str;
    return this;
  }

  /**
   * Set field descriptiom
   * @param {string} str
   */
  setDescription(str) {
    if (typeof str !== 'string' && typeof str !== 'number') throw new Error('Argumnent 1: Is not a string or number');
    this.description = str;
    return this;
  }

  /**
   * Set field type
   * @param {string} str
   */
  setType(str) {
    if (typeof str !== 'string' && typeof str !== 'number') throw new Error('Argumnent 1: Is not a string or number');
    this.type = str;
    return this;
  }

  /**
   * Set field name
   * @param {string} str
   */
  setName(str) {
    if (typeof str !== 'string' && typeof str !== 'number') throw new Error('Argumnent 1: Is not a string or number');
    this.name = str;
    return this;
  }

  /**
   * Set field attributes
   * @param {object} obj E.g. {title: "lorem"} = title="lorem"
   */
  setAttr(obj) {
    if (!StratoxItem.#isObject(obj)) throw new Error('Argumnent 1: Is not a object');
    this.attr = obj;
    return this;
  }

  /**
   * Set field configs
   * @param {object} obj
   */
  setConfig(obj) {
    if (!StratoxItem.#isObject(obj)) throw new Error('Argumnent 1: Is not a object');
    this.config = obj;
    return this;
  }

  /**
   * Set form multiple field
   * @param {object} obj
   */
  setFields(obj) {
    // Check first, so a rejected call leaves hasFields as it was (audit F24)
    if (!StratoxItem.#isObject(obj)) throw new Error('Argumnent 1: Is not a object');
    this.hasFields = true;
    const fields = {};
    Object.entries(obj).forEach(([key, value]) => {
      if (value instanceof StratoxItem) {
        const item = value;
        item.inGroup = true;
        fields[item.getName()] = item.get();
      } else {
        fields[key] = value;
      }
    });
    this.fields = fields;
    return this;
  }

  /**
   * Add items to fields (e.g. option, checkboxex, radios)
   * @param {object} obj { value: title }
   */
  setItems(obj) {
    if (!StratoxItem.#isObject(obj)) throw new Error('Argumnent 1: Is not a object');
    this.items = obj;
    return this;
  }

  /**
   * Set the fields value
   * @param {string|number} str
   */
  setValue(str) {
    if (typeof str !== 'string' && typeof str !== 'number') throw new Error('Argumnent 1 is not a string or number');
    this.value = str;
    return this;
  }

  /**
   * Set data will pass on the setted object data to the view
   * @param {object} obj
   */
  setData(obj) {
    if (!StratoxItem.#isObject(obj)) throw new Error('Argumnent 1: Is not a object');
    this.data = obj;
    return this;
  }

  /**
   * Will set appropriate data
   * @param {object} obj
   */
  set(obj) {
    if (this.compType === 'form') {
      if (typeof obj === 'function') {
        obj(this);
      } else {
        Object.assign(this, obj);
      }
    } else if (typeof obj === 'function') {
      obj(this.data);
    } else {
      Object.assign(this.data, obj);
    }
    return this;
  }

  /**
   * An object or an array, not null: typeof null is "object", but null breaks
   * the render later (audit F24, F25)
   * @param  {mixed} value
   * @return {boolean}
   */
  static #isObject(value) {
    return typeof value === 'object' && value !== null;
  }

  /**
   * WIll return all setted object
   * @return {object}
   */
  getObj() {
    return {
      type: this.type,
      label: this.label,
      description: this.description,
      name: this.name,
      attr: this.attr,
      config: this.config,
      fields: this.fields,
      items: this.items,
      data: this.data,
      hasFields: this.hasFields,
      value: this.value,
    };
  }

  /**
   * Merge object with man StratoxItem objects
   * @param  {object} data
   * @return {self}
   */
  merge(data) {
    Object.assign(this, data);
    return this;
  }

  /**
   * Det object with data
   * @return {object}
   */
  get() {
    const itemObject = this.getObj();
    Object.assign(itemObject, this.data);
    return itemObject;
  }

  /**
   * The HTML of the whole view this item belongs to, rendered again: every item of the
   * Stratox instance, not only this one (audit F27, kept by D-029)
   * @return {string}
   */
  toString() {
    return this.#container.get('view').execute();
  }

  /**
   * Update view (will only execute changes to the view)
   * @param  {string} key  Component name/key
   * @param  {object} data Component data
   * @return {void}
   */
  update(key, data) {
    if (this.#container) {
      let newKey = key;
      let newData = data;
      if (key !== undefined && typeof key !== 'string') {
        newKey = this.getName();
        newData = key;
      }
      this.#container.get('view').update(newKey, newData);
    }
  }
}
