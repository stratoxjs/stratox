// @vitest-environment happy-dom
import {
  afterAll, beforeAll, beforeEach, describe, expect, test, vi,
} from 'vitest';
import { Stratox, StratoxTemplate, html } from '../src/index';
import nestedFormSource from './fixtures/json/nested-form.json?raw';

// D-033: forms and views built from JSON, the way a backend sends a definition saved in a
// database. Every definition here goes through JSON.parse, so nothing but JSON data is used.
// Components cannot travel in JSON, so they are registered by name or loaded from the
// "directory" config (for form fields and group children too since audit stratox F45 was fixed).

let handlers;
let directory;

/**
 * Wait for the timers stratox uses (onload, propagation protection).
 * @return {Promise<void>}
 */
function nextTick() {
  return new Promise((resolve) => { setTimeout(resolve, 0); });
}

/**
 * A fresh copy of the nested form fixture: { fields, values }.
 * @return {object}
 */
function nestedForm() {
  return JSON.parse(nestedFormSource);
}

/**
 * Build a form from a JSON definition with form(name, definition), one call per field.
 * @param  {Stratox} stratox
 * @param  {object}  fields  { name: definition }
 * @return {Stratox}
 */
function buildFields(stratox, fields) {
  Object.entries(fields).forEach(([name, definition]) => stratox.form(name, definition));
  return stratox;
}

/**
 * Render the nested form fixture into #app inside a <form> and wait for the onload timers.
 * @return {Promise<Stratox>}
 */
async function mountNestedForm() {
  const { fields, values } = nestedForm();
  document.body.innerHTML = '<form id="form"><div id="app"></div></form>';
  const stratox = buildFields(new Stratox('#app'), fields);
  stratox.setValues(values);
  stratox.execute();
  await nextTick();
  return stratox;
}

/**
 * The name attributes of every field in the HTML, in order.
 * @param  {string} output
 * @return {string[]}
 */
function names(output) {
  return [...output.matchAll(/ name="([^"]*)"/g)].map((match) => match[1]);
}

/**
 * Parse posted form data the way PHP fills $_POST: "a[0][b][]" becomes { a: [{ b: [...] }] }.
 * Numeric keys make lists, so the result reads like the JSON a backend would store.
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

const click = (element) => element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
const app = () => document.getElementById('app');
const fieldNames = () => [...app().querySelectorAll('[name]')].map((element) => element.getAttribute('name'));

/**
 * Type into an input the way a browser reports it: set the value, fire input.
 * @param {Element} input
 * @param {string}  value
 */
function typeInto(input, value) {
  const field = input;
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

beforeAll(() => {
  handlers = Stratox.getConfigs('handlers');
  directory = Stratox.getConfigs('directory');
  Stratox.setConfigs({ handlers: { ...handlers, fields: StratoxTemplate }, directory: '/spec/fixtures/' });
  Stratox.setComponent('JsonIntro', ({ props }) => html`<h2>${props.headline}</h2>`);
  Stratox.setComponent('JsonNote', ({ props }) => html`<small>${props.text}</small>`);
});

afterAll(() => {
  Stratox.setConfigs({ handlers, directory });
});

// A form without a root element binds its events to body (audit stratox F48), so every test
// gets a new body, after the timers of the test before it have run.
beforeEach(async () => {
  await nextTick();
  document.body.replaceWith(document.createElement('body'));
});

describe('a form from a JSON definition', () => {
  test('form(name, definition) builds every field, with groups nested three levels', () => {
    const { fields, values } = nestedForm();
    const stratox = buildFields(new Stratox(), fields);
    stratox.setValues(values);

    expect(names(stratox.execute())).toEqual([
      'name',
      'level',
      'sections[0][title]',
      'sections[0][tags][]',
      'sections[0][tags][]',
      'sections[0][rows][0][label]',
      'sections[0][rows][0][cells][0][value]',
      'sections[0][rows][0][cells][1][value]',
      'sections[1][title]',
      'sections[1][tags][]',
      'sections[1][tags][]',
      'sections[1][rows][0][label]',
      'sections[1][rows][0][cells][0][value]',
      'sections[1][rows][1][label]',
      'sections[1][rows][1][cells][0][value]',
    ]);
  });

  test('the values from JSON fill text fields, selects and checkboxes at every level', () => {
    const { fields, values } = nestedForm();
    const stratox = buildFields(new Stratox(), fields);
    stratox.setValues(values);
    const output = stratox.execute();

    expect(output).toContain('name="name" value="Jane"');
    expect(output).toContain('<option value="2" selected="selected">Expert</option>');
    expect(output).toMatch(/name="sections\[0\]\[tags\]\[\]"[^>]* value="a" checked="checked"/);
    expect(output).toMatch(/name="sections\[0\]\[tags\]\[\]"[^>]* value="b" checked="checked"/);
    expect(output).not.toMatch(/name="sections\[1\]\[tags\]\[\]"[^>]* checked/);
    expect(output).toContain('name="sections[0][rows][0][cells][1][value]" value="c2"');
    expect(output).toContain('name="sections[1][rows][1][cells][0][value]" value="c3"');
  });

  test('a component named in the JSON renders with its data as props, also in every group row', () => {
    const { fields, values } = nestedForm();
    const stratox = buildFields(new Stratox(), fields);
    stratox.setValues(values);
    const output = stratox.execute();

    expect(output).toContain('<h2>Apply &lt;now&gt;</h2>');
    expect(output.match(/<small>cell<\/small>/g)).toHaveLength(4);
  });

  test('add(name, definition) renders the same form as form(name, definition)', () => {
    const viaForm = buildFields(new Stratox('#none'), nestedForm().fields);
    const viaAdd = new Stratox('#none');
    Object.entries(nestedForm().fields).forEach(([name, definition]) => viaAdd.add(name, definition));
    viaForm.setValues(nestedForm().values);
    viaAdd.setValues(nestedForm().values);

    expect(viaAdd.execute()).toBe(viaForm.execute());
  });

  test('fields can come as a JSON list with a name in each row, also inside a group', () => {
    const rows = JSON.parse(`[
      { "name": "email", "type": "text" },
      { "name": "links", "type": "group", "config": { "nestedNames": true },
        "fields": [{ "name": "url", "type": "text" }, { "name": "kind", "type": "select", "items": { "a": "A" } }] }
    ]`);
    const stratox = new Stratox();
    rows.forEach((definition) => stratox.form(definition.name, definition));
    stratox.setValues({ links: [{ url: 'x' }, { url: 'y', kind: 'a' }] });
    const output = stratox.execute();

    expect(names(output)).toEqual(['email', 'links[0][url]', 'links[0][kind]', 'links[1][url]', 'links[1][kind]']);
    expect(output).toContain('name="links[1][url]" value="y"');
  });

  test('one parsed definition renders the same in a second instance (guard, D-033)', () => {
    const { fields } = nestedForm();
    const first = buildFields(new Stratox('#none'), fields).execute();

    expect(buildFields(new Stratox('#none'), fields).execute()).toBe(first);
  });

  test('rendering leaves the definition\'s attr object as the backend sent it (audit stratox F47, fixed)', () => {
    const { fields } = nestedForm();
    const output = buildFields(new Stratox(), fields).execute();

    expect(fields.name.attr).toEqual({ required: true });
    expect(output).toContain('data-name="name"');
  });

  test('a group child\'s attr object is not changed either (audit stratox F47, fixed)', () => {
    const { fields } = nestedForm();
    const before = JSON.stringify(fields);
    buildFields(new Stratox(), fields).execute();

    expect(JSON.stringify(fields)).toBe(before);
  });
});

describe('what the backend receives', () => {
  test('the posted form data parses, PHP style, into the same nested structure as the JSON values', async () => {
    await mountNestedForm();

    expect(parsePosted(new FormData(document.getElementById('form')))).toEqual({
      name: 'Jane',
      level: '2',
      sections: [
        { title: 'S1', tags: ['a', 'b'], rows: [{ label: 'R1', cells: [{ value: 'c1' }, { value: 'c2' }] }] },
        { title: 'S2', rows: [{ label: 'R2', cells: [{ value: '' }] }, { label: 'R3', cells: [{ value: 'c3' }] }] },
      ],
    });
  });

  test('getValues() is the JSON values object, with an empty row added where a group had none', async () => {
    const stratox = await mountNestedForm();

    expect(JSON.parse(JSON.stringify(stratox.getValues())).sections[1].rows[0]).toEqual({ label: 'R2', cells: [{}] });
  });
});

describe('editing a JSON form at runtime', () => {
  test('typing at the third level writes into getValues()', async () => {
    const stratox = await mountNestedForm();

    typeInto(app().querySelector('[name="sections[0][rows][0][cells][1][value]"]'), 'typed');

    expect(stratox.getValues().sections[0].rows[0].cells).toEqual([{ value: 'c1' }, { value: 'typed' }]);
  });

  test('add-after in the innermost group adds a cell to that row only', async () => {
    const stratox = await mountNestedForm();

    click(app().querySelector('.wa-field-group-btn.after[data-name="sections,1,rows,1,cells"]'));
    await nextTick();

    expect(stratox.getValues().sections[1].rows[1].cells).toEqual([{ value: 'c3' }, {}]);
    expect(fieldNames()).toContain('sections[1][rows][1][cells][1][value]');
    expect(stratox.getValues().sections[0].rows[0].cells).toHaveLength(2);
  });

  test('deleting an outer row renames the fields of the rows after it', async () => {
    const stratox = await mountNestedForm();

    click(app().querySelector('.wa-field-group-delete-btn[data-name="sections"][data-position="0"]'));
    await nextTick();

    expect(stratox.getValues().sections.map((section) => section.title)).toEqual(['S2']);
    expect(app().querySelector('[name="sections[0][title]"]').getAttribute('value')).toBe('S2');
    expect(fieldNames()).not.toContain('sections[1][title]');
  });
});

describe('views from JSON', () => {
  const page = () => JSON.parse(`[
    { "component": "JsonIntro", "props": { "headline": "Welcome" } },
    { "component": "JsonNote", "props": { "text": "first" } },
    { "component": "JsonNote", "props": { "text": "second" } }
  ]`);

  test('view(name#key, props) renders registered components; the #key keeps repeated ones apart', () => {
    const stratox = new Stratox();
    page().forEach(({ component, props }, index) => stratox.view(`${component}#block${index}`, props));

    expect(stratox.execute()).toBe('<h2>Welcome</h2><small>first</small><small>second</small>');
  });

  test('without a #key the second view of a component replaces the first', () => {
    const stratox = new Stratox();
    page().forEach(({ component, props }) => stratox.view(component, props));

    expect(stratox.execute()).toBe('<h2>Welcome</h2><small>second</small>');
  });

  test('form(key, { type, data }) and add(key, { type, data }) render the same components', () => {
    const viaForm = new Stratox();
    const viaAdd = new Stratox();
    page().forEach(({ component, props }, index) => {
      viaForm.form(`block${index}`, { type: component, data: props });
      viaAdd.add(`block${index}`, { type: component, data: props });
    });

    expect(viaForm.execute()).toBe('<h2>Welcome</h2><small>first</small><small>second</small>');
    expect(viaAdd.execute()).toBe(viaForm.execute());
  });

  test('a view named in the JSON loads its module from the directory config', async () => {
    const stratox = new Stratox();
    stratox.view('AsyncSecond#json', { text: 'loaded' });
    stratox.execute();
    await stratox.ready();

    expect(stratox.getResponse()).toBe('<second>loaded</second>');
  });
});

describe('gaps found while testing JSON definitions, and their fixes', () => {
  test('a form field naming a component that is only in the directory loads it and renders it (audit stratox F45, fixed)', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const stratox = new Stratox();
    stratox.form('first', { type: 'AsyncFirst', data: { text: 'x' } });

    const output = stratox.execute();
    await stratox.ready();
    const errors = error.mock.calls.map((args) => args[0]);
    error.mockRestore();

    expect(output).toBe('');
    expect(stratox.getResponse()).toBe('<first>x</first>');
    expect(errors).toEqual([]);
  });

  test('a group child naming a component that is only in the directory loads it, at any depth (audit stratox F45, fixed)', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const stratox = new Stratox();
    const inner = { type: 'group', fields: { card: { type: 'AsyncSecond', data: { text: 'deep' } } } };
    stratox.form('rows', { type: 'group', fields: { inner } });

    stratox.execute();
    await stratox.ready();
    const errors = error.mock.calls.map((args) => args[0]);
    error.mockRestore();

    expect(stratox.getResponse()).toContain('<second>deep</second>');
    expect(errors).toEqual([]);
  });

  test('two fields of the same type from the directory both render; the type is looked up once (audit stratox F45, fixed)', async () => {
    const stratox = new Stratox();
    stratox.form('one', { type: 'AsyncTwoExports' });
    stratox.form('two', { type: 'AsyncTwoExports' });

    stratox.execute();
    await stratox.ready();

    expect(stratox.getResponse()).toBe('second exportsecond export');
  });

  test('a definition from JSON with a type from the directory renders like a registered one (audit stratox F45, fixed)', async () => {
    const definition = JSON.parse('{ "speaker": { "type": "AsyncSecond", "data": { "text": "from JSON" } }, "email": { "type": "text" } }');
    const stratox = new Stratox();
    Object.entries(definition).forEach(([name, field]) => stratox.form(name, field));

    stratox.execute();
    await stratox.ready();

    expect(stratox.getResponse()).toContain('<second>from JSON</second>');
    expect(stratox.getResponse()).toContain('name="email"');
  });

  test('setValues() after execute() is shown by the next update() (audit stratox F46, fixed)', async () => {
    document.body.innerHTML = '<div id="app"></div>';
    const stratox = new Stratox('#app');
    stratox.form('name', { type: 'text' });
    stratox.setValues({ name: 'first' });
    stratox.execute();
    await nextTick();

    stratox.setValues({ name: 'second' });
    stratox.update();

    expect(stratox.getValues()).toEqual({ name: 'second' });
    expect(app().querySelector('[name="name"]').getAttribute('value')).toBe('second');
  });

  test('new values with more group rows render those rows, and typing goes into the new values (audit stratox F46, fixed)', async () => {
    const { fields, values } = nestedForm();
    document.body.innerHTML = '<div id="app"></div>';
    const stratox = buildFields(new Stratox('#app'), fields);
    stratox.setValues(values);
    stratox.execute();
    await nextTick();
    const fromBackend = { name: 'Updated', sections: [{ title: 'A' }, { title: 'B' }, { title: 'C' }] };

    stratox.setValues(fromBackend);
    stratox.update();
    await nextTick();
    typeInto(app().querySelector('[name="sections[2][title]"]'), 'C typed');

    expect(fieldNames().filter((name) => name.endsWith('[title]'))).toEqual(['sections[0][title]', 'sections[1][title]', 'sections[2][title]']);
    expect(app().querySelector('[name="name"]').getAttribute('value')).toBe('Updated');
    expect(fromBackend.sections[2].title).toBe('C typed');
    expect(stratox.getValues()).toBe(fromBackend);
  });

  test('a form without a root element leaves the input of a form with one alone (audit stratox F48, fixed)', async () => {
    document.body.innerHTML = '<div id="loose"></div><div id="app"></div>';
    const looseValues = { rows: [{}] };
    const loose = new Stratox();
    loose.form('rows', { type: 'group', config: { nestedNames: true }, fields: { title: { type: 'text' } } });
    loose.setValues(looseValues);
    document.getElementById('loose').innerHTML = loose.execute();
    const rooted = new Stratox('#app');
    rooted.form('rows', { type: 'group', config: { nestedNames: true }, fields: { title: { type: 'text' } } });
    rooted.setValues({ rows: [{}] });
    rooted.execute();
    await nextTick();

    typeInto(document.querySelector('#loose [name="rows[0][title]"]'), 'typed in the loose form');
    typeInto(app().querySelector('[name="rows[0][title]"]'), 'typed in the rooted form');

    expect(rooted.getValues()).toEqual({ rows: [{ title: 'typed in the rooted form' }] });
    expect(looseValues).toEqual({ rows: [{ title: 'typed in the loose form' }] });
  });

  test('typing in a plain input on the page does not reach a form without a root element (audit stratox F48, fixed)', async () => {
    document.body.innerHTML = '<input id="search"><div id="loose"></div>';
    const looseValues = { rows: [{}] };
    const loose = new Stratox();
    loose.form('rows', { type: 'group', config: { nestedNames: true }, fields: { title: { type: 'text' } } });
    loose.setValues(looseValues);
    document.getElementById('loose').innerHTML = loose.execute();
    await nextTick();

    expect(() => typeInto(document.getElementById('search'), 'query')).not.toThrow();
    expect(looseValues).toEqual({ rows: [{}] });
  });

  test('a group button in a form without a root element still adds a row to that form (guard, audit stratox F48)', async () => {
    document.body.innerHTML = '<div id="loose"></div>';
    const looseValues = { rows: [{}] };
    const loose = new Stratox();
    loose.form('rows', { type: 'group', config: { nestedNames: true, controls: true }, fields: { title: { type: 'text' } } });
    loose.setValues(looseValues);
    document.getElementById('loose').innerHTML = loose.execute();
    await nextTick();

    click(document.querySelector('#loose .wa-field-group-btn.after'));

    expect(looseValues.rows).toEqual([{}, {}]);
  });

  test('changing the values object in place shows on the next update (guard, audit stratox F46)', async () => {
    document.body.innerHTML = '<div id="app"></div>';
    const stratox = new Stratox('#app');
    stratox.form('name', { type: 'text' });
    stratox.setValues({ name: 'first' });
    stratox.execute();
    await nextTick();

    Object.assign(stratox.getValues(), { name: 'second' });
    stratox.update();

    expect(app().querySelector('[name="name"]').getAttribute('value')).toBe('second');
  });
});
