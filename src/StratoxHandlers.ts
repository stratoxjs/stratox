/**
 * Stratox handlers
 * Author: Daniel Ronkainen
 * Description: Event handlers, registered under an id. Inline attributes such as onclick="..."
 *              call them through one window function (bind(), audit F10); data attributes such as
 *              data-stratox-click="7" reach them through one document listener per event type
 *              (on(), D-044). Internal: not exported from index.js.
 * Copyright: Apache License 2.0
 */

/** A registered handler: it gets the event, then any extra arguments from an inline attribute. */
export type Handler = (event: Event, ...args: unknown[]) => void;

declare global {
  interface Window {
    /** Set by Stratox: the function that inline handler attributes call */
    stratoxHandler?: typeof callHandler;
  }
}

const GLOBAL_NAME = 'stratoxHandler';

const handlers = new Map<string, Handler>();

const idsByOwner = new WeakMap<object, string[]>();

let lastId = 0;

// Event types the document already listens to for on() (D-044)
const delegatedTypes = new Set<string>();

/**
 * The window function that inline attributes call
 * @param  id    The handler id
 * @param  args  Passed on to the handler
 */
function callHandler(event: Event, id: string | number, ...args: unknown[]): void {
  const handler = handlers.get(String(id));
  if (typeof handler === 'function') {
    handler(event, ...args);
  }
}

/**
 * Keep a handler under a new id, listed with its owner so clearHandlers() can remove it
 * @return the id
 */
function register(owner: object, fn: Handler): string {
  lastId += 1;
  const id = String(lastId);
  handlers.set(id, fn);
  if (!idsByOwner.has(owner)) {
    idsByOwner.set(owner, []);
  }
  idsByOwner.get(owner)!.push(id);
  return id;
}

/**
 * Register a handler for an owner (a Stratox instance)
 * @param  fn  Called with the event and any extra arguments from the attribute
 * @return The call for an inline attribute, e.g. "stratoxHandler(event, '3')"
 */
export function addHandler(owner: object, fn: Handler): string {
  if (typeof window !== 'undefined' && typeof window[GLOBAL_NAME] !== 'function') {
    window[GLOBAL_NAME] = callHandler;
  }
  return `${GLOBAL_NAME}(event, '${register(owner, fn)}')`;
}

/**
 * Register a handler that an event reaches through a data attribute, without inline JavaScript
 * @param  type  The event type, e.g. "click"
 * @param  fn    Called with the event
 * @return The attribute, e.g. 'data-stratox-click="7"'
 */
export function addDelegatedHandler(owner: object, type: string, fn: (event: Event) => void): string {
  listenTo(type);
  return `data-stratox-${type}="${register(owner, fn)}"`;
}

/**
 * Listen to an event type once, on the document. The capture phase also sees events that do
 * not bubble, such as focus. The nearest element with the type's attribute picks the handler.
 */
function listenTo(type: string): void {
  if (delegatedTypes.has(type) || typeof document === 'undefined') {
    return;
  }
  delegatedTypes.add(type);
  const attribute = `data-stratox-${type}`;
  document.addEventListener(type, (event) => {
    // The target can be the document, which has no closest(); hence the ?.
    const element = (event.target as Element | null)?.closest?.(`[${attribute}]`);
    // The selector matched, so the element has the attribute
    const handler = element ? handlers.get(element.getAttribute(attribute)!) : undefined;
    if (typeof handler === 'function') {
      handler(event);
    }
  }, true);
}

/**
 * Remove every handler an owner has registered
 */
export function clearHandlers(owner: object): void {
  (idsByOwner.get(owner) ?? []).forEach((id) => handlers.delete(id));
  idsByOwner.delete(owner);
}

/**
 * The number of registered handlers, for tests
 */
export function countHandlers(): number {
  return handlers.size;
}
