/**
 * Stratox template
 * Author: Daniel Ronkainen
 * Description: A modern JavaScript template library that redefines how developers
 *              can effortlessly create dynamic views.
 * Copyright: Apache License 2.0
 */

/* eslint-disable @typescript-eslint/no-unused-vars -- every field method gets helper, used or not */

import StratoxBuilder from './StratoxBuilder.js';

export default class StratoxTemplate extends StratoxBuilder {
  /**
     * Create a container for you form item
     * @param  call return form item inside the callable
     */
  container(call: () => string): string {
    let requiredMark = '';
    let out = '';
    // The validation values are numbers
    if (((this.getValidation('length', 0) as number) > 0) || ((this.getValidation('hasLength', 1) as number) > 0)) {
      requiredMark = '*';
    }

    // conAttr.class replaces the width class; field-<name> is a styling hook that always stays
    const widthClass = (typeof this.conAttr?.class === 'string') ? this.conAttr.class : this.getClass('fieldWidth');
    this.conAttr.class = [this.getClass('field'), `field-${this.nameJoin}`, widthClass]
      .filter((name) => name !== '')
      .join(' ');

    // conAttr.id replaces the generated id instead of adding a second one (audit F30)
    const { id = this.getFieldID(), ...otherAttr } = this.conAttr;
    const conAttr = this.getAttrStr(otherAttr);
    // A form without a root element marks its fields, so its events can tell them apart (audit F42)
    const marker = this.formMarker ? ` data-stratox="${this.formMarker}"` : '';
    out = `<div id="${this.escapeHtml(id)}" data-index="${this.index}"${marker}${conAttr}>`;
    if (this.label) out += `<label>${this.label}${requiredMark}<div class="${this.classList(this.getClass('message'))}"></div></label>`;
    if (this.description) out += `<div class="${this.classList(this.getClass('description'))}">${this.description}</div>`;
    out += call();
    out += '</div>';
    return out;
  }

  /**
     * Single input field (without container)
     * @param  attributes Add attr to input tag
     */
  input(helper?: unknown, attributes?: Record<string, unknown>): string {
    let newAttr = attributes;
    if (typeof newAttr !== 'object') newAttr = {};

    // Default
    const args = {
      type: 'text',
      name: this.name,
      value: this.value,
      'data-index': this.index,
      ...newAttr,
    };
    // The show-password button that attr.type "password" used to add had no script; removed (audit F28, D-029)
    return `<input${this.getAttr(args)}>`;
  }

  /**
     * Regular input field
     */
  text(helper: unknown): string {
    return this.container(() => this.input());
  }

  /**
     * Password input field
     */
  password(helper: unknown): string {
    return this.container(() => this.input(helper, { type: 'password' }));
  }

  /**
     * Date input field
     */
  date(helper: unknown): string {
    return this.container(() => this.input(helper, { type: 'date' }));
  }

  /**
     * Date time input field
     */
  datetime(helper: unknown): string {
    return this.container(() => this.input(helper, { type: 'datetime-local' }));
  }

  /**
     * Hidden input field
     */
  hidden(helper: unknown): string {
    return this.input(helper, { type: 'hidden' });
  }

  /**
     * Textarea field
     */
  textarea(helper: unknown): string {
    const attr = this.getAttr({
      name: this.name,
      'data-index': this.index,
    });

    return this.container(() => `<textarea${attr}>${this.escapeHtml(this.value)}</textarea>`);
  }

  /**
     * Select field
     */
  select(helper: unknown): string {
    const attrName = ((this.attr && this.attr.multiple) ? `${this.name}[]` : this.name);
    const attr = this.getAttr({
      name: attrName,
      'data-index': this.index,
    });

    return this.container(() => {
      let out = `<select${attr} autocomplete="off">`;
      if (typeof this.data.items === 'object') {
        Object.entries(this.data.items).forEach(([value, name]) => {
          const selected = (this.isChecked(value)) ? ' selected="selected"' : '';
          out += `<option value="${this.escapeHtml(value)}"${selected}>${name}</option>`;
        });
      } else {
        console.warn('Object items parameter is missing.');
      }
      out += '</select>';
      return out;
    });
  }

  /**
     * Radio input field
     */
  radio(helper: unknown): string {
    const attr = this.getAttr({
      type: 'radio',
      name: this.name,
      'data-index': this.index,
    });

    return this.container(() => {
      let out = '';
      if (typeof this.data.items === 'object') {
        Object.entries(this.data.items).forEach(([value, name]) => {
          const checked = (this.isChecked(value)) ? ' checked="checked"' : '';
          out += `<label class="${this.classList(this.getClass('radio'))}"><input${attr} value="${this.escapeHtml(value)}"${checked}><span class="${this.classList(this.getClass('itemTitle'))}">${name}</span></label>`;
        });
      } else {
        console.warn('Object items parameter is missing.');
      }
      return out;
    });
  }

  /**
     * Checkbox input field
     */
  checkbox(helper: unknown): string {
    // Without items the field warns like select and radio instead of throwing (audit F14)
    const { items } = this.data;
    const hasItems = (typeof items === 'object' && items !== null);
    const length = hasItems ? Object.keys(items).length : 0;
    const attr = this.getAttr({
      type: 'checkbox',
      name: ((length > 1) ? `${this.name}[]` : this.name),
      'data-index': this.index,
    });

    return this.container(() => {
      let out = '';
      if (hasItems) {
        Object.entries(items).forEach(([value, name]) => {
          const checked = (this.isChecked(value)) ? ' checked="checked"' : '';
          out += `<label class="${this.classList(this.getClass('checkbox'))}"><input${attr} value="${this.escapeHtml(value)}"${checked}><span class="${this.classList(this.getClass('itemTitle'))}">${name}</span></label>`;
        });
      } else {
        console.warn('Object items parameter is missing.');
      }
      return out;
    });
  }

  /**
     * Submit button field
     */
  submit(helper: unknown): string {
    const attributes: Record<string, unknown> = {};
    const args = {
      type: 'submit',
      class: 'button bg-primary',
      name: this.name,
      value: this.value,
      ...attributes,
    };
    const attr = this.getAttr(args);
    return `<div class="${this.classList(this.getClass('submit'))}"><input${attr}></div>`;
  }

  /**
     * Group field(s). The layout classes come from getClass() (D-046)
     */
  group(): string {
    return this.container(() => {
      let out = '';
      // The wrapper and the rows get ids of their own, not the group's (audit F35)
      out += `<div id="${this.getFieldID()}-group" class="${this.classList(this.getClass('group'), 'wa-advanced-grouped-field')}">`;
      this.index++;
      this.groupFactory((row) => {
        out += row;
      }, true);
      out += '</div>';
      return out;
    });
  }
}
