/**
 * Stratox index file
 * Author: Daniel Ronkainen
 * Description: A modern JavaScript template library that redefines
 *              how developers can effortlessly create dynamic views.
 * Copyright: Apache License 2.0
 */

import Stratox from './Stratox.js';
import StratoxApp from './StratoxApp.js';
import StratoxContainer from './StratoxContainer.js';
import StratoxObserver from './StratoxObserver.js';
import StratoxBuilder from './StratoxBuilder.js';
import StratoxTemplate from './StratoxTemplate.js';
import {
  html, raw, escape, SafeHtml,
} from './StratoxHtml.js';

export {
  Stratox, StratoxApp, StratoxContainer, StratoxObserver, StratoxBuilder, StratoxTemplate, html, raw, escape, SafeHtml,
};

// Types only: they add nothing to the JavaScript
export type {
  ElementList, ViewElement, ViewKey, ExecuteCallback, DoneCallback, OnloadCallback, UpdateCallback, EventCallback,
  PartialOptions, PartialResult, BlockCallback, BlockOptions, BlockResult, BoundEventCallback,
} from './Stratox.js';
export type {
  AppConfigs, Component, ComponentArgs, ComponentOutput, AnyComponent,
} from './StratoxApp.js';
export type { Factory } from './StratoxContainer.js';
export type { ObserverData, ObserverCallback } from './StratoxObserver.js';
export type { FieldDefinition } from './StratoxBuilder.js';
// StratoxItem is not exported at runtime; form() and view() return one
export type { default as StratoxItem, ItemObject } from './StratoxItem.js';
