/**
 * Stratox App
 * Author: Daniel Ronkainen
 * Description: The configs, components and services that a group of views share.
 *              Several apps can live on one page without sharing anything (V-7, D-042).
 * Copyright: Apache License 2.0
 */

import StratoxContainer from './StratoxContainer.js';

/**
 * The configs a new app starts with
 * @return {object}
 */
function defaultConfigs() {
  return {
    directory: '',
    handlers: {
      fields: null,
      helper: (builder) => {
        // builder
        // GLOBAL container / helper / factory that will be passed on to all views
      },
    },
    cache: false, // Automatically clear cache if is false on dynamic import
    popegation: true, // Automatic DOM popegation protection
    morph: true, // Updates change only what differs, so focus and typed text survive (D-043)
  };
}

export default class StratoxApp {
  #configs = defaultConfigs();

  #components = {};

  #container = new StratoxContainer();

  /**
   * Make an app; Stratox.createApp(configs) does the same
   * @param {object} configs  See setConfigs()
   */
  constructor(configs = {}) {
    this.setConfigs(configs);
  }

  /**
   * Change configs
   * @param {object} configs  directory, handlers ({ fields, helper }), cache, propagation, morph
   * @return {self}
   */
  setConfigs(configs) {
    // "handlers" is merged one level deep, so { handlers: { fields } } keeps the default helper (audit F12)
    const { handlers, ...rest } = configs;
    Object.assign(this.#configs, rest);
    if (typeof handlers === 'object' && handlers !== null) {
      this.#configs.handlers = { ...this.#configs.handlers, ...handlers };
    }
    return this;
  }

  /**
   * Get one config, or all of them
   * @param  {string} key  Leave out for every config
   * @return {mixed}
   */
  getConfigs(key) {
    return (typeof key === 'string') ? this.#configs[key] : this.#configs;
  }

  /**
   * Register a component under a name
   * @param {string}   name
   * @param {function|Array} fn  The component, or an [exportName, component] pair
   * @return {self}
   */
  setComponent(name, fn) {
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
   * @param  {string} name
   * @return {function|null} Null when nothing is registered under the name
   */
  getComponent(name) {
    return Object.prototype.hasOwnProperty.call(this.#components, name) ? this.#components[name] : null;
  }

  /**
   * The services of this app, given to its components as `services`
   * @return {StratoxContainer}
   */
  container() {
    return this.#container;
  }
}
