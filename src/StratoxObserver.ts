/**
 * Stratox observer
 * Author: Daniel Ronkainen
 * Description: A modern JavaScript template library that redefines how developers
 *              can effortlessly create dynamic views.
 * Copyright: Apache License 2.0
 */

/** The observed data: the view's components, for Stratox. */
export type ObserverData = Record<string, unknown>;

/** A factory or the global hook: it gets the observed data on every notify(). */
export type ObserverCallback = (data: ObserverData) => unknown;

export default class StratoxObserver {
  #data: ObserverData = {};

  #isListening = false;

  #callables: ObserverCallback[] = [];

  // Not used by the observer: undefined unless your code sets it
  notified: unknown;

  // The global hook; kept apart from the static notified() method, so it cannot replace it (audit F2)
  static #hook: ObserverCallback | undefined;

  /**
   * @param  defaults  The data to start with; it is used as it is, not copied
   */
  constructor(defaults?: ObserverData) {
    if (typeof defaults === 'object') this.#data = defaults;
  }

  /**
     * Setter
     * @param obj  Changes to merge in, or a function that gets the data and returns them
     */
  set(obj: ObserverData | ((data: ObserverData) => ObserverData | void)): void {
    const changes = (typeof obj === 'function') ? obj(this.#data) : obj;
    Object.assign(this.#data, changes);
    // Before listener() the data changes quietly; after it, one set() notifies once (audit F23)
    if (this.#isListening) {
      this.notify();
    }
  }

  /**
     * Create a factory that will connect to the listener
     * @param  fn  Called with the data on every notify()
     */
  factory(fn: ObserverCallback): this {
    this.#callables.push(fn);
    return this;
  }

  /**
     * Start listening: from now on every set() notifies the factories
     */
  listener(): this {
    this.#isListening = true;
    return this;
  }

  /**
     * Notify the listener
     */
  notify(): void {
    if (typeof this.#callables === 'object') {
      this.#callables.forEach((fn) => {
        fn(this.#data);
      });
    }
    if (typeof StratoxObserver.#hook === 'function') {
      StratoxObserver.#hook(this.#data);
    }
  }

  /**
     * Access every notify call globally. A new hook replaces the previous one; null removes it.
     * @param  call
     */
  static notified(call: ObserverCallback | null): void {
    StratoxObserver.#hook = (typeof call === 'function') ? call : undefined;
  }

  /**
     * Stop all listeners and unset the proxy
     */
  stop(): void {
    this.#data = {};
    this.#isListening = false;
    this.#callables = [];
  }
}
