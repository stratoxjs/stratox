# Stratox

[![npm](https://img.shields.io/npm/v/stratox)](https://www.npmjs.com/package/stratox)
[![license](https://img.shields.io/npm/l/stratox)](LICENSE)

**Make any website dynamic. Build complex forms in minutes.**

Stratox is a tiny JavaScript library that brings components, live updates and a complete form builder to the
sites you already have. Keep your backend, your HTML and your CSS: point Stratox at an element, and that part of
the page comes alive.

```bash
npm install stratox
```

## Why Stratox

- **A form builder that does the hard part.** Repeating rows, rows inside rows, selects, radios, checkboxes and
  your own field types. Describe the form in a few lines, or send it from the server as JSON. Stratox renders it,
  keeps every value in sync, and names every input so your backend receives clean, nested data.
- **Dynamic, without a rewrite.** No single-page app, no takeover. Stratox only fills the elements you give it,
  so a PHP, Python, Ruby, .NET or CMS page stays exactly what it is, with interactive parts where you want them.
- **Tiny.** About 9 kB minified and gzipped, form builder included. Zero dependencies.
- **Easy.** A component is a function that returns HTML. If you can write a template string, you can write
  Stratox.
- **Safe by default.** Every value you put into markup is escaped, so data from users and servers cannot inject
  HTML.
- **Smooth updates.** On every change Stratox updates only what differs, so focus, the cursor and typed text
  stay where they are.
- **TypeScript included.** Written in TypeScript, with full types for components, props and forms.

## Forms in minutes

```js
import { Stratox, StratoxTemplate } from 'stratox';

// Turn on the built-in field types
Stratox.setConfigs({ handlers: { fields: StratoxTemplate } });

const form = new Stratox('#event-form');

form.form('name').setLabel('Event name');
form.form('category', {
  type: 'select',
  label: 'Category',
  items: { tech: 'Technology', design: 'Design' },
});

// Sessions the user can add and remove, each with speakers they can add and remove
form.form('sessions', { type: 'group', label: 'Sessions' })
  .setConfig({ nestedNames: true, controls: true })
  .setFields({
    title: { type: 'text', label: 'Session title' },
    speakers: {
      type: 'group',
      label: 'Speakers',
      config: { nestedNames: true, controls: true },
      fields: { name: { type: 'text', label: 'Speaker' } },
    },
  });

// Saved answers fill the form, rows included
form.setValues({
  name: 'Static Sites Day',
  category: 'tech',
  sessions: [{ title: 'Forms from JSON', speakers: [{ name: 'Ada' }, { name: 'Linus' }] }],
});

form.execute();
```

That is the whole form: labels, inputs, and buttons to add and remove rows at both levels. Put it inside your
own `<form>` and it submits like any other. Your backend receives nested data, with no parsing on your side:

```php
$_POST['sessions'][0]['speakers'][1]['name']; // "Linus"
```

And `form.getValues()` gives you the live answers as data at any moment, kept up to date while the user types
and adds or removes rows:

```json
{
  "name": "Static Sites Day",
  "category": "tech",
  "sessions": [
    {
      "title": "Forms from JSON",
      "speakers": [{ "name": "Ada" }, { "name": "Linus" }]
    }
  ]
}
```

### Forms straight from your database

Every field is plain data, so a whole form can live in your database and come to the page as JSON. Change the
form without changing the page:

```js
const definition = await fetch('/api/forms/event').then((response) => response.json());

const form = new Stratox('#event-form');
Object.entries(definition.fields).forEach(([name, field]) => form.form(name, field));
form.setValues(await fetch('/api/answers/42').then((response) => response.json()));
form.execute();
```

Built in: `text`, `textarea`, `select`, `radio`, `checkbox`, `date`, `datetime`, `password`, `hidden`, `submit`
and `group`.

### Your own fields

Add a field type by adding a method. Override any built-in one the same way:

```js
class MyFields extends StratoxTemplate {
  rating(helper) {
    return this.container(() => this.input(helper, { type: 'range', min: 1, max: 5 }));
  }
}

Stratox.setConfigs({ handlers: { fields: MyFields } });

form.form('score', { type: 'rating', label: 'Your rating' });
```

Any component can be a field too, and layout classes and icons are settings, so the markup fits your CSS.

## Make a static page dynamic

Your page stays server-rendered. Stratox takes over one element:

```html
<h1>Our products</h1>
<p>Everything here is plain HTML from your server.</p>

<div id="cart"></div>
```

```js
import { Stratox } from 'stratox';

Stratox.setComponent('Cart', ({ props, view, html }) => html`
  <p>Items in your cart: ${props.items}</p>
  <button type="button" ${view.on('click', (data) => { data.items += 1; })}>Add to cart</button>
`);

const cart = new Stratox('#cart');
cart.view('Cart', { items: 0 });
cart.execute();
```

Click the button and the cart renders again. Change it from anywhere else in your script:

```js
cart.update('Cart', { items: 5 });
```

Add as many islands to one page as you like. Each one can even get its own settings and components with
`Stratox.createApp()`.

## Components

A component gets one object with everything it needs: `props`, the `view` it renders in, the `html` tag and a
few helpers.

```js
Stratox.setComponent('Product', ({ props, html }) => html`
  <article>
    <h2>${props.title}</h2>
    <p>${props.description}</p>
  </article>
`);

const list = new Stratox('#products');
list.view('Product#lamp', { title: 'Lamp', description: 'Warm light.' });
list.view('Product#chair', { title: 'Chair', description: 'Sits well.' });
list.execute();
```

- **One component, many places:** give each use its own key, as in `Product#lamp`.
- **Escaped unless you say otherwise:** values in `html` are escaped. Wrap markup you trust in `raw()`.
- **Loaded when needed:** set a `directory`, and a component that is not registered yet is imported from its own
  file the first time it is used.
- **Shared services:** register a value or factory once, and every component receives it.

## TypeScript

```ts
import { Stratox } from 'stratox';
import type { Component } from 'stratox';

const Card: Component<{ title: string }> = ({ props, html }) => html`
  <div class="card">${props.title.toUpperCase()}</div>
`;

Stratox.setComponent('Card', Card);
```

## Need routing?

[@stratox/pilot](https://github.com/stratoxjs/StratoxPilot) is the router made for Stratox: map URLs to
components, catch links and forms, and change pages without a reload. About 4 kB more.

## Without a bundler

A bundler is the usual way to build a site today, and Stratox works with yours. For a quick page without any
build, import it straight from a CDN:

```html
<script type="module">
  import { Stratox } from 'https://cdn.jsdelivr.net/npm/stratox/dist/index.js';
</script>
```

## Details

- Runs in current Chrome, Edge, Firefox and Safari.
- Zero runtime dependencies.
- Documentation: [stratox.wazabii.se/stratox.js](https://stratox.wazabii.se/stratox.js)
- Upgrading from 3.x: see [MIGRATION.md](MIGRATION.md)
- Examples: `examples/` has plain pages, among them a form with three levels of rows built from JSON.
- License: [Apache 2.0](LICENSE)
