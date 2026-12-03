# Stratox

[![npm](https://img.shields.io/npm/v/stratox)](https://www.npmjs.com/package/stratox)
[![license](https://img.shields.io/npm/l/stratox)](LICENSE)

**Make your site dynamic, one element at a time.**

Stratox is a template engine for the site you already have. If you can write a JavaScript function that returns HTML, you can write a Stratox component. Use your own functions and expressions right in the markup. Stratox updates the element you choose and leaves the rest of the page alone.

**Build forms that follow the shape of your data.** Define the fields in JavaScript or JSON, fill them with saved answers and read the edited values back in the same structure. The names you choose carry through to the HTML and the data your server receives.

## Installation

```bash
npm install stratox
```

The npm package includes ready-to-use JavaScript and TypeScript types. Stratox needs no other library to run.

## Make a static page interactive

Start with a recipe for two. Add an element where you want the pasta quantity to appear.

```html
<div id="ingredients"></div>
```

The `Ingredients` component works out how much pasta to cook.

```js
import { Stratox } from 'stratox';

function addServing(props) {
  props.servings += 1;
}

function Ingredients({ props, view, html }) {
  return html`
    <p>Cook ${props.servings * 100} g of pasta for ${props.servings} people.</p>
    <button type="button" ${view.on('click', addServing)}>Add a serving</button>
  `;
}

const recipe = new Stratox('#ingredients');
recipe.view(Ingredients, { servings: 2 });
recipe.execute();
```

Click **Add a serving** and the quantity goes from 200 g to 300 g. `addServing` changes `props.servings`, and Stratox updates the text in place. The rest of the page stays untouched.

Inside `${...}` you can use ordinary JavaScript expressions. The `html` tag escapes the text you insert.

## Build dynamic forms with JavaScript or JSON

The form builder can render a list of guests with buttons to add and remove rows. Start with a form element.

```html
<form id="guests"></form>
```

### Build a form in JavaScript

Describe one guest’s fields in a group. Turn on `controls` to let people add or remove guests.

```js
import { Stratox, StratoxTemplate } from 'stratox';

Stratox.setConfigs({ handlers: { fields: StratoxTemplate } });

const form = new Stratox('#guests');
form.form('guests')
  .setType('group')
  .setLabel('Guests')
  .setConfig({ nestedNames: true, controls: true })
  .setFields({
    name: { type: 'text', label: 'Name' },
    dietaryNeeds: { type: 'text', label: 'Dietary needs' },
  });
form.execute();
```

### Load a saved form and its answers

A form definition is plain data, so you can save it as JSON alongside answers. For example, `guests.json` could contain the following.

```json
{
  "fields": {
    "guests": {
      "type": "group",
      "label": "Guests",
      "config": { "nestedNames": true, "controls": true },
      "fields": {
        "name": { "type": "text", "label": "Name" },
        "dietaryNeeds": { "type": "text", "label": "Dietary needs" }
      }
    }
  },
  "answers": {
    "guests": [{ "name": "Ada", "dietaryNeeds": "Vegetarian" }]
  }
}
```

Keep the setup through `const form = new Stratox('#guests');` and replace the rest with the code below. Load field definitions from a trusted source, since labels can contain HTML.

```js
const response = await fetch('./guests.json');
const { fields, answers } = await response.json();

for (const [name, field] of Object.entries(fields)) {
  form.form(name, field);
}
form.setValues(answers);
form.execute();
```

Ada’s row is already filled in when the form opens. Values stay current as people type. After adding Sam, `JSON.stringify(form.getValues())` gives you the data to save.

```json
{
  "guests": [
    { "name": "Ada", "dietaryNeeds": "Vegetarian" },
    { "name": "Sam", "dietaryNeeds": "No nuts" }
  ]
}
```

Your app can save this JSON separately from the field definitions. To resume editing, parse the saved JSON and pass the resulting object to `setValues()`.

Need more than a guest list? You can nest groups to give each guest their own list of workshops, or use a component of your own as a field.

### Name your fields once

Use the field names your backend already expects. Stratox carries the names you choose in JavaScript or JSON through to the HTML and the submitted values.

A registration form can ask for a contact email and an email for each guest. Both fields can be called `email`. Where you put the field determines where you’ll find the answer.

In the JavaScript example above, keep the setup through `const form = new Stratox('#guests');` and replace the rest with this code.

```js
form.form('email').setLabel('Contact email').setAttr({ type: 'email' });

form.form('guests')
  .setType('group')
  .setLabel('Guests')
  .setConfig({ nestedNames: true, controls: true })
  .setFields({
    email: { type: 'text', label: 'Guest email', attr: { type: 'email' } },
  });

form.execute();
```

With two guests, the inputs have these names.

```html
<input type="email" name="email">
<input type="email" name="guests[0][email]">
<input type="email" name="guests[1][email]">
```

A regular form submission sends each address under the name shown above. In JavaScript, `form.getValues()` returns the same information as an object.

```json
{
  "email": "contact@example.com",
  "guests": [
    { "email": "ada@example.com" },
    { "email": "sam@example.com" }
  ]
}
```

With `nestedNames: true`, Stratox keeps the guest numbers in sync as people add or remove rows. The contact email stays at the top level.

## Learn more

- [Documentation](https://stratox.wazabii.se/stratox.js)
- [A form built from JSON](examples/json-form)
- [Migrating from 3.x](MIGRATION.md)
- [Apache 2.0 license](LICENSE)
