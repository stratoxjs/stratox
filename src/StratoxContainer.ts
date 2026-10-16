/**
 * Stratox Container
 * Author: Daniel Ronkainen
 * Description: A modern JavaScript template library that redefines how
 *              developers can effortlessly create dynamic views.
 * Copyright: Apache License 2.0
 */

/**
 * A factory: get(key, ...args) calls it with the arguments and `this` set to the container, and returns its
 * result. `never[]` lets a factory take any arguments.
 */
export type Factory = (this: StratoxContainer, ...args: never[]) => unknown;

export default class StratoxContainer {
  #service: Record<string, unknown> = {};

  /**
   * Has container/factory
   * @param  key  Uniq identifier
   */
  has(key: string): boolean {
    // The key decides, not the value, so a stored false, null or undefined counts (audit F22)
    return Object.prototype.hasOwnProperty.call(this.#service, key);
  }

  /**
   * Check if is container
   * @param  key
   */
  isContainer(key: string): boolean {
    return (this.has(key) && !this.isFactory(key));
  }

  /**
   * Check if is factory
   * @param  key
   */
  isFactory(key: string): boolean {
    return (typeof this.#getService(key) === 'function');
  }

  /**
   * Get a container or factory. The type parameter only names what you expect back; it is not checked.
   * @param  key   Uniq identifier
   * @param  args  pass argumnets to factory
   * @return The stored value, or what the factory returns
   */
  get<T = unknown>(key: string, ...args: unknown[]): T {
    if (this.has(key)) {
      const service = this.#getService(key);
      if (this.isFactory(key)) {
        // isFactory() checked that it is a function
        return (service as (...factoryArgs: unknown[]) => T).apply(this, args);
      }
      return service as T;
    }
    throw new Error(`Tring to get a container (${key}) that does not exists. Either create it with @set or check if it exists with @has to avoid this message.`);
  }

  /**
   * Get a container or factory, or a default when the key is missing
   * @param  key           Uniq identifier
   * @param  defaultValue  Given when the key is missing; '' when it is left out or null
   */
  read(key: string, defaultValue?: unknown): unknown {
    return this.has(key) ? this.get(key) : (defaultValue ?? '');
  }

  /**
   * Set a container OR factory
   * @param key        Uniq identifier
   * @param value      Whatever you want to share; a function is stored as a factory
   * @param overwrite  Will throw exception if already been defined if args overwrite false.
   */
  set(key: string, value: unknown, overwrite?: boolean): this {
    let type;
    let hasOverwrite = overwrite;
    if (typeof overwrite !== 'boolean') hasOverwrite = false;
    if (!hasOverwrite && this.has(key)) {
      type = (this.isFactory(key)) ? 'factory' : 'container';
      throw new Error(`The ${type} (${key}) already defined. Set argument 3 to true to overwrite, with caution; it may remove key functionalities.`);
    }
    this.#service[key] = value;
    return this;
  }

  /**
   * Set a factory ONLY
   * @param key        Uniq identifier
   * @param factory    A function; it is stored as given, not checked
   * @param overwrite  Will throw exception if already been defined if args overwrite false.
   */
  setFactory(key: string, factory: Factory, overwrite?: boolean): this {
    let hasOverwrite = overwrite;
    if (typeof overwrite !== 'boolean') hasOverwrite = false;
    if (!hasOverwrite && this.has(key)) {
      if (!this.isFactory(key)) {
        throw new Error(`(${key}) Has already been defined, but has been defined as a container and not factory. If you want to overwrite the container as factory then set overwrite argument to true.`);
      } else {
        throw new Error(`The factory (${key}) has already been defined. If you want to overwrite the factory then set overwrite argument to true.`);
      }
    }

    this.#service[key] = factory;
    return this;
  }

  /**
   * Will reset the container
   * @param  exclude  Keys to keep; without it every service is removed
   */
  resetAll(exclude: string[] = []): void {
    const keptServices: Record<string, unknown> = {};
    exclude.forEach((key) => {
      if (this.has(key)) {
        // Copy what is stored, so a kept factory stays a factory (audit F15)
        keptServices[key] = this.#service[key];
      }
    });
    this.#service = keptServices;
  }

  /**
   * List all services
   * @return The stored services themselves (not a copy), factories not called
   */
  list(): Record<string, unknown> {
    return this.#service;
  }

  /**
   * Get service
   * @param  key
   * @return Undefined if none; check with has()
   */
  #getService(key: string): unknown {
    return this.has(key) ? this.#service[key] : undefined;
  }
}
