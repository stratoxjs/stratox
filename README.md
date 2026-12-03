# Stratox

[![npm](https://img.shields.io/npm/v/stratox)](https://www.npmjs.com/package/stratox)
[![license](https://img.shields.io/npm/l/stratox)](LICENSE)

Stratox is a JavaScript template engine for adding interaction to part of an existing page. It includes a form builder and TypeScript types, with no runtime dependencies.

```bash
npm install stratox
```

## Make a static page interactive

Your recipe serves two. Give readers cooking for four a button to double the quantities. Add this element where the ingredient list belongs.

```html
<div id="ingredients"></div>
```

A component is a function that returns HTML. Inside the template, `${...}` takes ordinary JavaScript expressions. The `html` tag escapes the text you insert.

```js
import { Stratox } from 'stratox';

function Ingredients({ props, view, html }) {
  const scale = props.doubled ? 2 : 1;

  return html`
    <h2>Ingredients for ${2 * scale}</h2>
    <ul>
      <li>${200 * scale} g pasta</li>
      <li>${2 * scale} tomatoes</li>
    </ul>
    <button type="button" ${view.on('click', (data) => {
      data.doubled = !data.doubled;
    })}>${props.doubled ? 'Reset' : 'Double'}</button>
  `;
}

const recipe = new Stratox('#ingredients');
recipe.view(Ingredients, { doubled: false });
recipe.execute();
```

The event callback receives the component’s props as `data`. Clicking the button changes those props and updates the ingredients in place. The rest of the page stays untouched.

## Forms with rows people can add

The form builder can render a list of guests with buttons to add and remove rows. Start with a form element.

```html
<form id="guests"></form>
```

Describe one guest’s fields in a `group`. Stratox repeats them for each guest.

```js
import { Stratox, StratoxTemplate } from 'stratox';

Stratox.setConfigs({ handlers: { fields: StratoxTemplate } });

const form = new Stratox('#guests');
form.form('guests', {
  type: 'group',
  label: 'Guests',
  config: { nestedNames: true, controls: true },
  fields: {
    name: { type: 'text', label: 'Name' },
    dietaryNeeds: { type: 'text', label: 'Dietary needs' },
  },
});
form.execute();
```

`form.getValues()` stays up to date as people type. Here’s what it returns for two guests.

```json
{
  "guests": [
    { "name": "Ada", "dietaryNeeds": "Vegetarian" },
    { "name": "Sam", "dietaryNeeds": "No nuts" }
  ]
}
```

Groups can contain other groups, and Stratox handles the row indices and input names, such as `guests[0][name]`. The field definition is plain data, so it can also come from a server as JSON.

## Learn more

- [Documentation](https://stratox.wazabii.se/stratox.js)
- [A form built from JSON](examples/json-form)
- [Migrating from 3.x](MIGRATION.md)
- [Apache 2.0 license](LICENSE)
