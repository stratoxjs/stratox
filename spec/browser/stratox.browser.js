import {
  afterAll, beforeAll, beforeEach, describe, expect, test,
} from 'vitest';
import { Stratox, StratoxTemplate, html } from '../../src/index';
import nestedFormSource from '../fixtures/json/nested-form.json?raw';

// Roadmap 2.13: critical paths in real browsers (Chromium, Firefox, WebKit), run with
// `npm run test:browser`. The same behaviour is tested in more detail in happy-dom;
// these tests prove it holds where users run it, and cover what happy-dom cannot
// (inline onclick handlers, groups with several rows).

let handlers;

/**
 * Wait for the timers stratox uses (onload, propagation protection).
 * @return {Promise<void>}
 */
function nextTick() {
  return new Promise((resolve) => { setTimeout(resolve, 0); });
}

/**
 * Render into #app and wait for the onload timers.
 * @param  {function} build  gets the Stratox instance
 * @param  {object}   values optional values for setValues
 * @return {Promise<Stratox>}
 */
async function mount(build, values) {
  const stratox = new Stratox('#app');
  build(stratox);
  if (values) stratox.setValues(values);
  stratox.execute();
  await nextTick();
  return stratox;
}

const app = () => document.getElementById('app');

beforeAll(() => {
  handlers = Stratox.getConfigs('handlers');
  Stratox.setConfigs({ handlers: { ...handlers, fields: StratoxTemplate } });
});

afterAll(() => {
  Stratox.setConfigs({ handlers });
});

beforeEach(() => {
  document.body.replaceWith(document.createElement('body'));
  document.body.innerHTML = '<div id="app"></div>';
});

describe('element insert', () => {
  test('execute writes the output into the root element', async () => {
    function BrowserHello({ props }) { return html`<b>${props.text}</b>`; }
    await mount((view) => view.view(BrowserHello, { text: 'hello' }));

    expect(app().innerHTML).toBe('<b>hello</b>');
  });

  test('an update renders into the element again', async () => {
    function BrowserCounter({ props }) { return html`<b>${props.n}</b>`; }
    const stratox = await mount((view) => view.view(BrowserCounter, { n: 1 }));

    stratox.getItem().set({ n: 2 }).update();

    expect(app().innerHTML).toBe('<b>2</b>');
  });
});

describe('escaping by default (D-030)', () => {
  test('an onerror payload in props does not run, also in a plain string', async () => {
    window.stratoxXss = 0;
    const payload = '<img src="x" onerror="window.stratoxXss += 1">';
    function BrowserTagged({ props, html: tag }) { return tag`<p>${props.text}</p>`; }
    function BrowserPlain({ props }) { return `<p>${props.text}</p>`; }
    await mount((view) => {
      view.view(BrowserTagged, { text: payload });
      view.view(BrowserPlain, { text: payload });
    });
    await new Promise((resolve) => { setTimeout(resolve, 100); });

    expect(app().querySelector('img')).toBeNull();
    expect(window.stratoxXss).toBe(0);
  });

  test('a javascript: URL in href is neutralized (D-030, X-3)', async () => {
    function BrowserLink({ props }) { return html`<a href="${props.url}">link</a>`; }
    await mount((view) => view.view(BrowserLink, { url: 'javascript:window.stratoxXss = 1' }));

    expect(app().querySelector('a').getAttribute('href')).toBe('unsafe:javascript:window.stratoxXss = 1');
  });
});

describe('bind', () => {
  test('a click on a button with the inline handler calls fn and renders again', async () => {
    function BrowserClicker({ props, view }) {
      const handler = view.bind((data) => {
        const changed = data;
        changed.n += 1;
      });
      return html`<button type="button" onclick="${handler}">${props.n}</button>`;
    }
    await mount((view) => view.view(BrowserClicker, { n: 1 }));

    app().querySelector('button').click();
    await nextTick();

    expect(app().querySelector('button').textContent).toBe('2');
  });
});

describe('group fields with several rows', () => {
  const controlledRows = (form) => {
    form.form('rows', { type: 'group' })
      .setFields({ title: { type: 'text' } })
      .setConfig({ nestedNames: true, controls: true });
    form.form('after');
  };

  test('later rows and fields after a group with controls are HTML elements (audit stratox F20)', async () => {
    await mount(controlledRows, { rows: [{ title: 'A' }, { title: 'B' }] });

    const secondRow = app().querySelector('input[name="rows[1][title]"]');
    const fieldAfter = app().querySelector('input[name="after"]');

    expect(secondRow.namespaceURI).toBe('http://www.w3.org/1999/xhtml');
    expect(secondRow.closest('svg')).toBeNull();
    expect(fieldAfter.closest('svg')).toBeNull();
  });

  test('typing in the second row writes into the values object', async () => {
    const values = { rows: [{ title: 'A' }, { title: 'B' }] };
    await mount(controlledRows, values);
    const input = app().querySelector('input[name="rows[1][title]"]');

    input.value = 'typed';
    input.dispatchEvent(new Event('input', { bubbles: true }));

    expect(values.rows).toEqual([{ title: 'A' }, { title: 'typed' }]);
  });

  test('add-after on the second row adds a third row; delete removes the first', async () => {
    const values = { rows: [{ title: 'A' }, { title: 'B' }] };
    await mount(controlledRows, values);

    app().querySelector('.wa-field-group-btn.after[data-position="1"]').click();
    await nextTick();
    expect(values.rows).toEqual([{ title: 'A' }, { title: 'B' }, {}]);
    expect(app().querySelectorAll('input[name^="rows["]')).toHaveLength(3);

    app().querySelector('.wa-field-group-delete-btn[data-position="0"]').click();
    await nextTick();
    expect(values.rows).toEqual([{ title: 'B' }, {}]);
    expect([...app().querySelectorAll('input[name^="rows["]')].map((input) => input.value)).toEqual(['B', '']);
  });

  test('the last row has no delete button', async () => {
    const values = { rows: [{ title: 'A' }, { title: 'B' }] };
    await mount(controlledRows, values);

    app().querySelector('.wa-field-group-delete-btn[data-position="1"]').click();
    await nextTick();

    expect(values.rows).toEqual([{ title: 'A' }]);
    expect(app().querySelector('.wa-field-group-delete-btn')).toBeNull();
  });

  test('clicking two boxes of a multi-item checkbox keeps both values (audit stratox F40, fixed)', async () => {
    const values = { tags: [] };
    await mount((form) => {
      form.form('tags').setType('checkbox').setItems({ a: 'A', b: 'B' });
      controlledRows(form);
    }, values);

    app().querySelector('input[name="tags[]"][value="b"]').click();
    app().querySelector('input[name="tags[]"][value="a"]').click();

    expect(values.tags).toEqual(['a', 'b']);
  });
});

/**
 * Parse posted form data the way PHP fills $_POST: "a[0][b][]" becomes { a: [{ b: [...] }] }.
 * @param  {FormData} formData
 * @return {object}
 */
function parsePosted(formData) {
  const posted = {};
  [...formData.entries()].forEach(([name, value]) => {
    const keys = name.replace(/\]/g, '').split('[');
    let target = posted;
    keys.forEach((key, index) => {
      if (index === keys.length - 1) {
        if (key === '') {
          target.push(value);
        } else {
          target[key] = value;
        }
        return;
      }
      const next = keys[index + 1];
      if (target[key] === undefined) {
        target[key] = (next === '' || /^\d+$/.test(next)) ? [] : {};
      }
      target = target[key];
    });
  });
  return posted;
}

describe('a form built from JSON, groups nested three levels (D-033)', () => {
  beforeAll(() => {
    Stratox.setComponent('JsonIntro', ({ props }) => html`<h2>${props.headline}</h2>`);
    Stratox.setComponent('JsonNote', ({ props }) => html`<small>${props.text}</small>`);
  });

  /**
   * Render the JSON fixture into #app inside a <form>.
   * @return {Promise<Stratox>}
   */
  async function mountJsonForm() {
    const { fields, values } = JSON.parse(nestedFormSource);
    document.body.innerHTML = '<form id="form"><div id="app"></div></form>';
    return mount((form) => {
      Object.entries(fields).forEach(([name, definition]) => form.form(name, definition));
    }, values);
  }

  const posted = () => parsePosted(new FormData(document.getElementById('form')));

  test('the browser posts names a PHP backend parses into the JSON structure', async () => {
    await mountJsonForm();

    expect(posted()).toEqual({
      name: 'Jane',
      level: '2',
      sections: [
        { title: 'S1', tags: ['a', 'b'], rows: [{ label: 'R1', cells: [{ value: 'c1' }, { value: 'c2' }] }] },
        { title: 'S2', rows: [{ label: 'R2', cells: [{ value: '' }] }, { label: 'R3', cells: [{ value: 'c3' }] }] },
      ],
    });
  });

  test('typing, a checkbox click, adding an inner row and deleting an outer row keep values and page in step', async () => {
    const stratox = await mountJsonForm();
    const deepInput = app().querySelector('[name="sections[1][rows][1][cells][0][value]"]');
    deepInput.value = 'typed';
    deepInput.dispatchEvent(new Event('input', { bubbles: true }));
    app().querySelector('[name="sections[1][tags][]"][value="b"]').click();

    app().querySelector('.wa-field-group-btn.after[data-name="sections,1,rows,1,cells"]').click();
    await nextTick();
    app().querySelector('.wa-field-group-delete-btn[data-name="sections"][data-position="0"]').click();
    await nextTick();

    expect(stratox.getValues().sections).toEqual([
      { title: 'S2', tags: ['b'], rows: [{ label: 'R2', cells: [{}] }, { label: 'R3', cells: [{ value: 'typed' }, {}] }] },
    ]);
    expect(posted().sections).toEqual([
      { title: 'S2', tags: ['b'], rows: [{ label: 'R2', cells: [{ value: '' }] }, { label: 'R3', cells: [{ value: 'typed' }, { value: '' }] }] },
    ]);
  });
});

describe('a form without a root element on a page with other inputs (audit stratox F48, fixed)', () => {
  test('typing in a plain input elsewhere on the page raises no error and leaves the form\'s values alone', async () => {
    document.body.innerHTML = '<input id="search"><div id="loose"></div>';
    const looseValues = { rows: [{}] };
    const loose = new Stratox();
    loose.form('rows', { type: 'group', config: { nestedNames: true }, fields: { title: { type: 'text' } } });
    loose.setValues(looseValues);
    document.getElementById('loose').innerHTML = loose.execute();
    await nextTick();
    const errors = [];
    const record = (event) => errors.push(event.message);
    window.addEventListener('error', record);

    const search = document.getElementById('search');
    search.value = 'query';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    const own = document.querySelector('#loose [name="rows[0][title]"]');
    own.value = 'typed';
    own.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
    window.removeEventListener('error', record);

    expect(errors).toEqual([]);
    expect(looseValues).toEqual({ rows: [{ title: 'typed' }] });
  });
});

describe('components loaded from the directory config (V-2, audit stratox F45, fixed)', () => {
  let directory;
  beforeAll(() => {
    directory = Stratox.getConfigs('directory');
    Stratox.setConfigs({ directory: '/spec/fixtures/' });
  });
  afterAll(() => {
    Stratox.setConfigs({ directory });
  });

  test('a form field and a group child name modules in the directory; the form renders once both have loaded', async () => {
    const definition = JSON.parse(`{
      "first": { "type": "AsyncFirst", "data": { "text": "field" } },
      "rows": { "type": "group", "fields": { "card": { "type": "AsyncSecond", "data": { "text": "child" } } } }
    }`);
    const stratox = new Stratox('#app');
    Object.entries(definition).forEach(([name, field]) => stratox.form(name, field));

    stratox.execute();
    expect(app().innerHTML).toBe('');
    await stratox.ready();

    expect(app().querySelector('first').textContent).toBe('field');
    expect(app().querySelector('second').textContent).toBe('child');
  });
});

describe('updates keep focus and typed text (V-10, D-043)', () => {
  test('typing in a view while it updates keeps focus, the cursor and the typed text', async () => {
    const stratox = new Stratox('#app');
    const item = stratox.view(function LiveSearch({ props }) {
      return html`<input name="q" value=""><p>${props.hits} hits</p>`;
    }, { hits: 0 });
    stratox.execute();
    await nextTick();
    const input = app().querySelector('input');
    input.focus();
    input.value = 'stratox';
    input.setSelectionRange(3, 3);

    item.set({ hits: 7 }).update();
    await nextTick();

    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('stratox');
    expect(input.selectionStart).toBe(3);
    expect(app().querySelector('p').textContent).toBe('7 hits');
  });

  test('adding a group row keeps the field the user is typing in, with its cursor', async () => {
    const values = { rows: [{ title: 'A' }, { title: 'B' }] };
    const stratox = await mount((form) => form.form('rows', { type: 'group' })
      .setFields({ title: { type: 'text' } })
      .setConfig({ nestedNames: true, controls: true }), values);
    const first = app().querySelector('[name="rows[0][title]"]');
    first.focus();
    first.value = 'Abc';
    first.dispatchEvent(new Event('input', { bubbles: true }));
    first.setSelectionRange(1, 1);

    // A row added by code while the user types, through the public API
    stratox.getValues().rows.push({});
    stratox.update();
    await nextTick();

    expect(app().querySelectorAll('[name$="[title]"]')).toHaveLength(3);
    expect(document.activeElement).toBe(first);
    expect(first.selectionStart).toBe(1);
    expect(values.rows).toEqual([{ title: 'Abc' }, { title: 'B' }, {}]);
  });

  test('add-before still adds one row and delete still deletes one (D-043)', async () => {
    const values = { rows: [{ title: 'A' }] };
    await mount((form) => form.form('rows', { type: 'group' })
      .setFields({ title: { type: 'text' } })
      .setConfig({ nestedNames: true, controls: true }), values);

    app().querySelector('.wa-field-group-btn.before').click();
    await nextTick();
    expect(values.rows).toEqual([{}, { title: 'A' }]);

    app().querySelector('.wa-field-group-delete-btn[data-position="0"]').click();
    await nextTick();
    expect(values.rows).toEqual([{ title: 'A' }]);
  });
});

describe('view.on(): events without inline JavaScript (D-044)', () => {
  test('a click and typing reach their handlers through data attributes, and the view renders again', async () => {
    let typed = '';
    const stratox = new Stratox('#app');
    stratox.view(function OnCounter({ props, view }) {
      return html`<input ${view.on('input', (data, v, item, event) => { typed = event.target.value; }, false)}>
        <button ${view.on('click', (data) => { const changed = data; changed.n += 1; })}>${props.n}</button>`;
    }, { n: 0 });
    stratox.execute();
    await nextTick();
    const input = app().querySelector('input');

    input.value = 'abc';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    app().querySelector('button').click();
    await nextTick();

    expect(typed).toBe('abc');
    expect(app().querySelector('button').textContent).toBe('1');
    expect(app().innerHTML).not.toMatch(/\son[a-z]+=/);
  });
});
