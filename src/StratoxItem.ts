import StratoxContainer from './StratoxContainer.js';
import type Stratox from './Stratox.js';
import type { UpdateCallback } from './Stratox.js';

/** An item as plain data, from get() and getObj(); get() adds the keys of `data` */
export interface ItemObject {
  type: string | number;
  label: string | number;
  description: string | number;
  name: string | number;
  attr: Record<string, unknown>;
  config: Record<string, unknown>;
  fields: Record<string, unknown>;
  items: Record<string, unknown>;
  data: Record<string, unknown>;
  hasFields: boolean;
  value: string | number;
  [key: string]: unknown;
}

export default class StratoxItem {
  compType = '';

  #container: StratoxContainer | undefined;

  type: string | number = '';

  label: string | number = '';

  description: string | number = '';

  name: string | number = '';

  attr: Record<string, unknown> = {};

  config: Record<string, unknown> = {};

  fields: Record<string, unknown> = {};

  items: Record<string, unknown> = {};

  value: string | number = '';

  hasFields = false;

  isLoading = false;

  inGroup = false; // Set by setFields: the item renders inside a group, not on its own (audit F37)

  data: Record<string, unknown> = {}; // Merge all values to data

  constructor(type: string | number) {
    if (typeof type !== 'string' && typeof type !== 'number') throw new Error(`Argumnent 1: The type/key component name should be a string value and not (${typeof type}).`);
    this.type = type;
  }

  /**
   * Start creating a form item
   * @param name
   * @param  data  Merged into the item
   */
  static form(name: string | number, data?: Record<string, unknown>): StratoxItem {
    const item = new StratoxItem(name);
    item.compType = 'form';
    item.setType('text');
    item.setName(name);
    return item.merge(data);
  }

  /**
   * Start creating a view item
   * @param  key   The view name; "#defualt" is added when it has no "#"
   * @param  data  The view's data
   */
  static view(key: string | number, data: Record<string, unknown>): StratoxItem {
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
   * @param type
   * @param  data  Merged into the item
   */
  static fromData(type: string | number, data?: Record<string, unknown>): StratoxItem {
    const item = new StratoxItem(type);
    return item.merge(data);
  }

  /**
   * Every view name should be created with this
   */
  static getViewName(name: string | number): string {
    // A numeric key is allowed, like in the constructor (audit F26)
    let newName = String(name);
    if (newName.indexOf('#') < 0) {
      newName += '#defualt';
    }
    return newName;
  }

  setLoading(bool: boolean): void {
    this.isLoading = bool;
  }

  /**
   * Get container
   */
  setContainer(container: StratoxContainer): void {
    if (!(container instanceof StratoxContainer)) throw new Error('Must be an intsance of StratoxContainer');
    this.#container = container;
  }

  /**
   * Get field type
   */
  getType(): string | number {
    return this.type;
  }

  /**
   * Get field name
   */
  getName(): string | number {
    return this.name;
  }

  /**
   * Get component type (view or form)
   */
  getCompType(): string {
    return this.compType;
  }

  /**
   * Set field label
   */
  setLabel(str: string | number): this {
    if (typeof str !== 'string' && typeof str !== 'number') throw new Error('Argumnent 1: Is not a string or number');
    this.label = str;
    return this;
  }

  /**
   * Set field descriptiom
   */
  setDescription(str: string | number): this {
    if (typeof str !== 'string' && typeof str !== 'number') throw new Error('Argumnent 1: Is not a string or number');
    this.description = str;
    return this;
  }

  /**
   * Set field type
   */
  setType(str: string | number): this {
    if (typeof str !== 'string' && typeof str !== 'number') throw new Error('Argumnent 1: Is not a string or number');
    this.type = str;
    return this;
  }

  /**
   * Set field name
   */
  setName(str: string | number): this {
    if (typeof str !== 'string' && typeof str !== 'number') throw new Error('Argumnent 1: Is not a string or number');
    this.name = str;
    return this;
  }

  /**
   * Set field attributes
   * @param obj E.g. {title: "lorem"} = title="lorem"
   */
  setAttr(obj: Record<string, unknown>): this {
    if (!StratoxItem.#isObject(obj)) throw new Error('Argumnent 1: Is not a object');
    this.attr = obj;
    return this;
  }

  /**
   * Set field configs
   */
  setConfig(obj: Record<string, unknown>): this {
    if (!StratoxItem.#isObject(obj)) throw new Error('Argumnent 1: Is not a object');
    this.config = obj;
    return this;
  }

  /**
   * Set form multiple field
   */
  setFields(obj: Record<string, unknown>): this {
    // Check first, so a rejected call leaves hasFields as it was (audit F24)
    if (!StratoxItem.#isObject(obj)) throw new Error('Argumnent 1: Is not a object');
    this.hasFields = true;
    const fields: Record<string, unknown> = {};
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
   * @param obj { value: title }
   */
  setItems(obj: Record<string, unknown>): this {
    if (!StratoxItem.#isObject(obj)) throw new Error('Argumnent 1: Is not a object');
    this.items = obj;
    return this;
  }

  /**
   * Set the fields value
   */
  setValue(str: string | number): this {
    if (typeof str !== 'string' && typeof str !== 'number') throw new Error('Argumnent 1 is not a string or number');
    this.value = str;
    return this;
  }

  /**
   * Set data will pass on the setted object data to the view
   */
  setData(obj: Record<string, unknown>): this {
    if (!StratoxItem.#isObject(obj)) throw new Error('Argumnent 1: Is not a object');
    this.data = obj;
    return this;
  }

  /**
   * Will set appropriate data: a form item merges `obj` into itself or calls it with itself; a
   * view item merges it into its data or calls it with its data
   */
  set(obj: Record<string, unknown> | ((target: StratoxItem | Record<string, unknown>) => void)): this {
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
   */
  static #isObject(value: unknown): boolean {
    return typeof value === 'object' && value !== null;
  }

  /**
   * WIll return all setted object
   */
  getObj(): ItemObject {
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
   */
  merge(data?: Record<string, unknown>): this {
    Object.assign(this, data);
    return this;
  }

  /**
   * Det object with data
   */
  get(): ItemObject {
    const itemObject = this.getObj();
    Object.assign(itemObject, this.data);
    return itemObject;
  }

  /**
   * The HTML of the whole view this item belongs to, rendered again: every item of the
   * Stratox instance, not only this one (audit F27, kept by D-029)
   * Needs a container: setContainer()
   */
  toString(): string {
    return this.#container!.get<Stratox>('view').execute();
  }

  /**
   * Update view (will only execute changes to the view)
   * @param  key   Component name/key; leave out for this item, or give the data here
   * @param  data  Component data, or a function; see Stratox update()
   */
  update(key?: string | Record<string, unknown>, data?: Record<string, unknown> | UpdateCallback): void {
    if (this.#container) {
      let newKey: string | number | Record<string, unknown> | undefined = key;
      let newData = data;
      if (key !== undefined && typeof key !== 'string') {
        newKey = this.getName();
        newData = key;
      }
      // An object key was moved to newData above
      this.#container.get<Stratox>('view').update(newKey as string | number | undefined, newData);
    }
  }
}
