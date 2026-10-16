/**
 * Stratox App
 * Author: Daniel Ronkainen
 * Description: The configs, components and services that a group of views share.
 *              Several apps can live on one page without sharing anything (V-7, D-042).
 * Copyright: Apache License 2.0
 */

import StratoxContainer from './StratoxContainer.js';
import type StratoxBuilder from './StratoxBuilder.js';

/** An app's configs. setConfigs() takes any of them, and keys of your own. */
export interface AppConfigs {
  /** Where components that are not registered are imported from */
  directory: string;
  handlers: {
    /** A form handler class extending StratoxBuilder; null or undefined for StratoxBuilder itself */
    fields?: typeof StratoxBuilder | null;
    /** Given to form fields as `helper`; a function is called with each form builder for it */
    helper?: unknown;
  };
  /** false: dynamic imports get a query string, so the browser does not cache them */
  cache: boolean;
  /** Automatic DOM propagation protection (misspelled; `propagation` wins when both are set) */
  popegation: boolean;
  propagation?: boolean;
  /** Updates change only what differs, so focus and typed text survive (D-043) */
  morph: boolean;
  /** Form builder layout classes; the builder has the defaults (D-046) */
  classes: Record<string, string>;
  /** Form builder group button icons: add, delete (D-046) */
  icons: Record<string, string>;
  [key: string]: unknown;
}

/** A registered component. Its arguments are described where Stratox calls it. */
export type Component = (...args: never[]) => unknown;

/**
 * The configs a new app starts with
 */
function defaultConfigs(): AppConfigs {
  return {
    directory: '',
    handlers: {
      fields: null,
      // The parameter shows what a helper function gets
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      helper: (builder: StratoxBuilder) => {
        // builder
        // GLOBAL container / helper / factory that will be passed on to all views
      },
    },
    cache: false, // Automatically clear cache if is false on dynamic import
    popegation: true, // Automatic DOM popegation protection
    morph: true, // Updates change only what differs, so focus and typed text survive (D-043)
    classes: {}, // Form builder layout classes; the builder has the defaults (D-046)
    icons: {}, // Form builder group button icons: add, delete (D-046)
  };
}

export default class StratoxApp {
  #configs = defaultConfigs();

  #components: Record<string, Component> = {};

  #container = new StratoxContainer();

  /**
   * Make an app; Stratox.createApp(configs) does the same
   * @param configs  See setConfigs()
   */
  constructor(configs: Partial<AppConfigs> = {}) {
    this.setConfigs(configs);
  }

  /**
   * Change configs
   * @param configs  directory, handlers ({ fields, helper }), cache, propagation, morph,
   *                 classes, icons
   */
  setConfigs(configs: Partial<AppConfigs>): this {
    // These are merged one level deep, so { handlers: { fields } } keeps the default helper (audit F12)
    // and { classes: { field } } keeps the other classes (D-046)
    const { handlers, classes, icons, ...rest } = configs;
    Object.assign(this.#configs, rest);
    Object.entries({ handlers, classes, icons }).forEach(([key, value]) => {
      if (typeof value === 'object' && value !== null) {
        this.#configs[key] = { ...this.#configs[key] as object, ...value };
      }
    });
    return this;
  }

  /**
   * Get one config, or all of them
   * @param  key  Leave out for every config
   */
  getConfigs(): AppConfigs;

  getConfigs<K extends string>(key: K): AppConfigs[K];

  getConfigs(key?: string): unknown {
    return (typeof key === 'string') ? this.#configs[key] : this.#configs;
  }

  /**
   * Register a component under a name
   * @param fn  The component, or an [exportName, component] pair
   */
  setComponent(name: string, fn: Component | [string, Component]): this {
    let component = fn;
    // Dynamic imports hand over [exportName, exportedFunction] pairs
    if (typeof fn !== 'function' && fn?.length === 2) {
      component = fn[1];
    }
    if (typeof component !== 'function') {
      throw new Error('The argument 2 in @setComponent has to be a callable');
    }
    this.#components[name] = component;
    return this;
  }

  /**
   * Get a registered component
   * @return Null when nothing is registered under the name
   */
  getComponent(name: string): Component | null {
    return Object.prototype.hasOwnProperty.call(this.#components, name) ? this.#components[name] : null;
  }

  /**
   * The services of this app, given to its components as `services`
   */
  container(): StratoxContainer {
    return this.#container;
  }
}
