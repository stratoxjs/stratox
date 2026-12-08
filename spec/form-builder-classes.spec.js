// @vitest-environment happy-dom
import { describe, expect, test } from 'vitest';
import { Stratox, StratoxTemplate } from '../src/index';

// D-046 (V-9 item 4): the form builder's layout classes and group icons come from the app's
// "classes" and "icons" configs. The defaults are today's markup; the classes the code
// depends on (wa-field-group-btn, wa-field-group-delete-btn, before, after, form-group-icon,
// wa-advanced-grouped-field, field-<name>) stay.

/**
 * Wait for the timers stratox uses.
 * @return {Promise<void>}
 */
function nextTick() {
  return new Promise((resolve) => { setTimeout(resolve, 0); });
}

/**
 * Render a form in a new app with the form builder on.
 * @param  {function} build  gets the Stratox instance
 * @param  {object}   configs extra app configs, e.g. { classes: { ... } }
 * @return {string}
 */
function render(build, configs = {}) {
  const app = Stratox.createApp({ handlers: { fields: StratoxTemplate }, ...configs });
  const stratox = new Stratox(null, app);
  build(stratox);
  return stratox.execute();
}

const groupForm = (form) => form.form('rows', { type: 'group' })
  .setFields({ title: { type: 'text' } })
  .setConfig({ controls: true });

describe('default classes', () => {
  test('without a config the markup is today\'s', () => {
    const output = render((form) => {
      form.form('name', { label: 'Name', description: 'Your name' });
      form.form('save', { type: 'submit', value: 'Save' });
    });

    expect(output).toContain('class="mb-15 field-name w-full"');
    expect(output).toContain('<div class="message hide"></div>');
    expect(output).toContain('<div class="description legend">Your name</div>');
    expect(output).toContain('<div class="submit grow flex justify-end">');
  });

  test('getConfigs shows no classes or icons until they are set', () => {
    const app = Stratox.createApp();

    expect(app.getConfigs('classes')).toEqual({});
    expect(app.getConfigs('icons')).toEqual({});
  });
});

describe('configured classes', () => {
  test('field, fieldWidth, message, description and submit', () => {
    const output = render((form) => {
      form.form('name', { label: 'Name', description: 'Your name' });
      form.form('save', { type: 'submit', value: 'Save' });
    }, {
      classes: {
        field: 'form-row', fieldWidth: 'full', message: 'error', description: 'help', submit: 'actions',
      },
    });

    expect(output).toContain('class="form-row field-name full"');
    expect(output).toContain('<div class="error"></div>');
    expect(output).toContain('<div class="help">Your name</div>');
    expect(output).toContain('<div class="actions">');
  });

  test('radio, checkbox and itemTitle', () => {
    const output = render((form) => {
      form.form('size', { type: 'radio', items: { s: 'Small' } });
      form.form('extra', { type: 'checkbox', items: { y: 'Yes' } });
    }, { classes: { radio: 'choice', checkbox: 'tick', itemTitle: 'text' } });

    expect(output).toContain('<label class="choice"><input');
    expect(output).toContain('<label class="tick"><input');
    expect(output).toContain('<span class="text">Small</span>');
  });

  test('group, groupRow and the buttons keep the classes the code needs', () => {
    const output = render(groupForm, {
      classes: {
        group: 'repeater', groupRow: 'repeater-row', addBefore: 'up', addAfter: 'down', delete: 'remove',
      },
    });

    expect(output).toContain('class="repeater wa-advanced-grouped-field"');
    expect(output).toContain('<div class="repeater-row" data-length="1">');
    expect(output).toContain('<a class="wa-field-group-btn form-group-icon before up"');
    expect(output).toContain('<a class="wa-field-group-btn form-group-icon after down"');
  });

  test('an empty class leaves only the fixed ones, without extra spaces', () => {
    const output = render(groupForm, { classes: { field: '', fieldWidth: '', addBefore: '' } });

    expect(output).toContain('class="field-rows"');
    expect(output).toContain('<a class="wa-field-group-btn form-group-icon before"');
  });

  test('conAttr.class still replaces fieldWidth', () => {
    const output = render((form) => form.form('name', { conAttr: { class: 'half' } }), { classes: { fieldWidth: 'full' } });

    expect(output).toContain('class="mb-15 field-name half"');
  });

  test('setConfigs merges classes one level deep: setting one keeps the others', () => {
    const app = Stratox.createApp({ classes: { field: 'a' } });
    app.setConfigs({ classes: { message: 'b' } });

    expect(app.getConfigs('classes')).toEqual({ field: 'a', message: 'b' });
  });

  test('a class value is escaped in the attribute', () => {
    const output = render((form) => form.form('name'), { classes: { field: 'a"><b' } });

    expect(output).toContain('class="a&quot;&gt;&lt;b field-name w-full"');
  });

  test('each app has its own classes (D-042)', () => {
    const first = render((form) => form.form('name'), { classes: { field: 'first' } });
    const second = render((form) => form.form('name'));

    expect(first).toContain('class="first field-name w-full"');
    expect(second).toContain('class="mb-15 field-name w-full"');
  });
});

describe('configured icons', () => {
  test('add and delete icons are the configured markup', () => {
    const output = render((form) => {
      groupForm(form);
      form.setValues({ rows: [{}, {}] });
    }, { icons: { add: '<i>+</i>', delete: '<i>x</i>' } });

    expect(output).toContain('<i>+</i></a>');
    expect(output).toContain('<i>x</i></a>');
    expect(output).not.toContain('<svg');
  });
});

describe('getClass() in a custom template', () => {
  test('a custom field reads the configured class, or the default', () => {
    class ClassTemplate extends StratoxTemplate {
      rating() {
        return this.container(() => `<x-rating class="${this.getClass('itemTitle')}"></x-rating>`);
      }
    }
    const configured = render((form) => form.form('stars', { type: 'rating' }), {
      handlers: { fields: ClassTemplate }, classes: { itemTitle: 'stars' },
    });
    const byDefault = render((form) => form.form('stars', { type: 'rating' }), { handlers: { fields: ClassTemplate } });

    expect(configured).toContain('<x-rating class="stars">');
    expect(byDefault).toContain('<x-rating class="title">');
  });
});

describe('the group buttons still work with other classes', () => {
  test('add and delete by click', async () => {
    document.body.innerHTML = '<div id="app"></div>';
    const app = Stratox.createApp({
      handlers: { fields: StratoxTemplate },
      classes: { addAfter: 'down', delete: 'remove' },
      icons: { add: '+', delete: 'x' },
    });
    const values = { rows: [{ title: 'A' }] };
    const stratox = new Stratox('#app', app);
    groupForm(stratox);
    stratox.setValues(values);
    stratox.execute();
    await nextTick();

    document.querySelector('.wa-field-group-btn.after').click();
    await nextTick();
    expect(values.rows).toEqual([{ title: 'A' }, {}]);

    document.querySelector('.wa-field-group-delete-btn[data-position="1"]').click();
    await nextTick();
    expect(values.rows).toEqual([{ title: 'A' }]);
  });
});
