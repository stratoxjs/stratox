/**
 * Stratox handlers
 * Author: Daniel Ronkainen
 * Description: Event handlers, registered under an id. Inline attributes such as onclick="..."
 *              call them through one window function (bind(), audit F10); data attributes such as
 *              data-stratox-click="7" reach them through one document listener per event type
 *              (on(), D-044). Internal: not exported from index.js.
 * Copyright: Apache License 2.0
 */

const GLOBAL_NAME = 'stratoxHandler';

const handlers = new Map();

const idsByOwner = new WeakMap();

let lastId = 0;

// Event types the document already listens to for on() (D-044)
const delegatedTypes = new Set();

/**
 * The window function that inline attributes call
 * @param  {Event}  event
 * @param  {string} id     The handler id
 * @param  {...mixed} args Passed on to the handler
 * @return {void}
 */
function callHandler(event, id, ...args) {
  const handler = handlers.get(String(id));
  if (typeof handler === 'function') {
    handler(event, ...args);
  }
}

/**
 * Keep a handler under a new id, listed with its owner so clearHandlers() can remove it
 * @param  {object}   owner
 * @param  {function} fn
 * @return {string} the id
 */
function register(owner, fn) {
  lastId += 1;
  const id = String(lastId);
  handlers.set(id, fn);
  if (!idsByOwner.has(owner)) {
    idsByOwner.set(owner, []);
  }
  idsByOwner.get(owner).push(id);
  return id;
}

/**
 * Register a handler for an owner (a Stratox instance)
 * @param  {object}   owner
 * @param  {function} fn  Called with the event and any extra arguments from the attribute
 * @return {string}       The call for an inline attribute, e.g. "stratoxHandler(event, '3')"
 */
export function addHandler(owner, fn) {
  if (typeof window !== 'undefined' && typeof window[GLOBAL_NAME] !== 'function') {
    window[GLOBAL_NAME] = callHandler;
  }
  return `${GLOBAL_NAME}(event, '${register(owner, fn)}')`;
}

/**
 * Register a handler that an event reaches through a data attribute, without inline JavaScript
 * @param  {object}   owner
 * @param  {string}   type  The event type, e.g. "click"
 * @param  {function} fn    Called with the event
 * @return {string}         The attribute, e.g. 'data-stratox-click="7"'
 */
export function addDelegatedHandler(owner, type, fn) {
  listenTo(type);
  return `data-stratox-${type}="${register(owner, fn)}"`;
}

/**
 * Listen to an event type once, on the document. The capture phase also sees events that do
 * not bubble, such as focus. The nearest element with the type's attribute picks the handler.
 * @param  {string} type
 * @return {void}
 */
function listenTo(type) {
  if (delegatedTypes.has(type) || typeof document === 'undefined') {
    return;
  }
  delegatedTypes.add(type);
  const attribute = `data-stratox-${type}`;
  document.addEventListener(type, (event) => {
    const element = event.target?.closest?.(`[${attribute}]`);
    const handler = element ? handlers.get(element.getAttribute(attribute)) : undefined;
    if (typeof handler === 'function') {
      handler(event);
    }
  }, true);
}

/**
 * Remove every handler an owner has registered
 * @param  {object} owner
 * @return {void}
 */
export function clearHandlers(owner) {
  (idsByOwner.get(owner) ?? []).forEach((id) => handlers.delete(id));
  idsByOwner.delete(owner);
}

/**
 * The number of registered handlers, for tests
 * @return {number}
 */
export function countHandlers() {
  return handlers.size;
}
