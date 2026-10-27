# Stratox

[![npm](https://img.shields.io/npm/v/stratox)](https://www.npmjs.com/package/stratox)

**Components, live views and complete forms for ordinary web pages. No build step, no dependencies.**

Stratox is a small JavaScript library for adding dynamic parts to the sites you already have. A component is a
plain function that returns HTML. A form, even one with rows inside rows, is plain data, so it can come straight
from your backend as JSON. It loads as an ES module in any modern browser: one `<script type="module">` tag is
enough.

## Who it is for

- **Server-rendered sites** (PHP, Python, Ruby, .NET, Node, or a CMS) that need interactive parts without being
  rewritten as a single-page app.
- **Developers who want components but no toolchain.** No bundler, no compiler, no `node_modules` on the server.
  A bundler and TypeScript work too, if you use them.
- **Form-heavy work:** admin panels, booking and registration, surveys, CMS editors, configurators. This is where
  Stratox is strongest.

## What it solves

Adding interactivity to an existing page usually means bringing in a framework and a build pipeline. Building
dynamic forms is worse: repeating rows, rows inside rows, keeping typed values when rows are added or removed,
naming every input so the server can read it back, and doing all of it safely.

Stratox handles that for you:

- **Forms as data.** Every field is a plain object. Build forms in code, or send the whole definition from the
  server as JSON.
- **Repeaters to any depth.** Groups of fields that the user can add and remove, nested as deep as you need.
  Stratox names every input so it posts as nested arrays: `sessions[0][speakers][1][name]` arrives in PHP as
  `$_POST['sessions'][0]['speakers'][1]['name']`.
- **One source of truth.** Pass the saved answers with `setValues()`; `getValues()` gives the same object back, kept
  up to date while the user types and adds or removes rows.
- **Components and fields in one namespace.** Any component can be a field type, and any field type can be
  replaced or added.
- **Safe by default.** Every value inserted into markup is escaped, and `javascript:` links are neutralised.
- **Updates that keep the user's place.** Only what changed is touched, so focus, the cursor and typed text survive
  a re-render.

## Install

```bash
npm install stratox
```

```js
import { Stratox } from 'stratox';
```

Or with no install at all, straight from a CDN on a plain page (pin a version in production):

```html
<script type="module">
  import { Stratox } from 'https://cdn.jsdelivr.net/npm/stratox/dist/index.js';
</script>
```

## Quick start

```html
<div id="app"></div>

<script type="module">
  import { Stratox } from 'https://cdn.jsdelivr.net/npm/stratox/dist/index.js';

  Stratox.setComponent('Counter', ({ props, view, html }) => html`
    <h1>Hello ${props.name}</h1>
    <p>Clicked ${props.count} times</p>
    <button type="button" ${view.on('click', (data) => { data.count += 1; })}>Add one</button>
  `);

  const view = new Stratox('#app');
  view.view('Counter', { name: 'World', count: 0 });
  view.execute();
</script>
```

A component gets one object: `props` (its data), `view`, the `html` tag and a few helpers. Changing the data in an
event renders the view again. `view.on()` writes a `data-` attribute instead of inline JavaScript, so it works with
a strict Content Security Policy.

## The form builder

Turn it on once with the built-in field templates, then describe the form:

```js
import { Stratox, StratoxTemplate } from 'stratox';

Stratox.setConfigs({ handlers: { fields: StratoxTemplate } });

const form = new Stratox('#event-form');
form.form('name').setLabel('Event name');
form.form('category', {
  type: 'select',
  label: 'Category',
  items: { tech: 'Technology', design: 'Design' },
});

// A repeater with a repeater inside it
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

form.setValues({
  name: 'Static Sites Day',
  sessions: [{ title: 'Forms from JSON', speakers: [{ name: 'Ada' }, { name: 'Linus' }] }],
});
form.execute();
```

Wrap the element in your own `<form>` and it posts like any HTML form. The inputs are named
`name`, `category`, `sessions[0][title]`, `sessions[0][speakers][0][name]` and `sessions[0][speakers][1][name]`.
`controls: true` adds the buttons to add a row before or after, and to remove one. While the user works,
`form.getValues()` returns the current answers in the same shape you passed in.

### A whole form from JSON

Because every field is data, a form definition can be stored in a database and sent to the page as it is:

```js
const definition = await fetch('/api/forms/event').then((response) => response.json());
const answers = await fetch('/api/answers/42').then((response) => response.json());

const form = new Stratox('#event-form');
Object.entries(definition.fields).forEach(([name, field]) => form.form(name, field));
form.setValues(answers);
form.execute();
```

A field's `type` is a built-in field (`text`, `textarea`, `select`, `radio`, `checkbox`, `date`, `password`,
`hidden`, `group` and more), a registered component, or the name of a component file that Stratox loads on demand
(see below). The `examples/json-form` page in this repository is a complete form with three levels of rows.

### Your own field types

Field types are methods of a template class. Extend `StratoxTemplate` to change a built-in field or add your own:

```js
import { Stratox, StratoxTemplate } from 'stratox';

class MyFields extends StratoxTemplate {
  rating(helper) {
    return this.container(() => this.input(helper, { type: 'range', min: 1, max: 5 }));
  }
}

Stratox.setConfigs({ handlers: { fields: MyFields } });

const form = new Stratox('#review');
form.form('score', { type: 'rating', label: 'Your rating' });
form.execute();
```

Layout classes and the row button icons are configs too (`classes`, `icons`), so the markup fits your CSS.

## Components

```js
import { Stratox } from 'stratox';

Stratox.setComponent('Product', ({ props, html }) => html`
  <article>
    <h2>${props.title}</h2>
    <p>${props.description}</p>
  </article>
`);

const list = new Stratox('#products');
list.view('Product#first', { title: 'Lamp', description: 'Warm light.' });
list.view('Product#second', { title: 'Chair', description: 'Sits well.' });
list.execute();

// Later: change the data and render only what changed
list.update('Product#first', { title: 'Desk lamp' });
```

- **Escaping:** every `${...}` inside `html` is escaped, except markup from `html` itself or from `raw()`, which
  is how you insert HTML you trust. A component that returns a plain string is shown as text.
- **Several islands on one page:** `Stratox.createApp()` gives each part of a page its own configs, components and
  services: `new Stratox('#cart', shopApp)`.
- **Components on demand:** set a `directory` and a view or field named `PriceTable` that is not registered is
  imported from `PriceTable.js` in that folder when it is first used. Give a full URL, since the import runs
  inside the library: `Stratox.setConfigs({ directory: new URL('/components/', location.href).href })`.
  `await view.ready()` waits until everything has rendered.
- **Services:** values and factories you register on the app's container reach every component, as `services`
  and by name.

## TypeScript

Stratox is written in TypeScript and ships its types. Components can be typed by their props:

```ts
import { Stratox } from 'stratox';
import type { Component } from 'stratox';

const Card: Component<{ title: string; count?: number }> = ({ props, html }) => html`
  <div class="card">${props.title.toUpperCase()}</div>
`;

Stratox.setComponent('Card', Card);
```

## Routing

For pages that change without reloading, pair Stratox with its router,
[@stratox/pilot](https://github.com/stratoxjs/StratoxPilot): routes map URLs to components, and links and forms
can be caught and dispatched without a page load.

## Good to know

- **Zero runtime dependencies.**
- **Browsers:** current Chrome, Edge, Firefox and Safari, as plain ES modules.
- **Package:** the entry is `stratox`; files inside the package are not part of the API.
- **Documentation:** [stratox.wazabii.se/stratox.js](https://stratox.wazabii.se/stratox.js)
- **Examples:** the `examples/` folder has plain HTML pages with no bundler. Build once with `npm run build`, serve
  the repository folder with any static web server, and open `/examples/`.

## License

[Apache License 2.0](LICENSE)
