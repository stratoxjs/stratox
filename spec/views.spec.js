import { expect, test, it } from 'vitest'
import Stratox from '../src/Stratox';
import { html, raw } from '../src/index';
import PreComponent from './PreComponent';

Stratox.setConfigs({
  directory: '/spec/'
});

// Preload and bind components to a custom key
Stratox.setComponent("PreComponent", PreComponent);

function myTestComponent({ props }) {
  return `${props.title}${props.desc}`;
}

function myTestComponentPartial({ props, view }) {
  const { output: out1 } = view.partial({ test: myTestComponent }, props);
  const { output: out2 } = view.partial({ test: myTestComponent }, props);

  return `${out1}${out2}`;
}

/**
 * Run execute() and wait for its callback, which is called once the views are built.
 * execute() returns the output string, not a promise, so the callback resolves one instead.
 * @param  {Stratox} stratox
 * @return {Promise<string>} the response at the time the callback ran
 */
function executeAndWait(stratox) {
  return new Promise((resolve) => {
    stratox.execute(() => {
      resolve(stratox.getResponse());
    });
  });
}

function myTestComponentBlock({ props }) {
  const block = this.block({ test: myTestComponent }, props);
  return html`${block}${raw(block.view.execute())}`;
}

test('Component 1', () => {
  const stratox = new Stratox();
  stratox.view(myTestComponent, {
    title: 'hello',
    desc: 'World',
  });
  expect(stratox.execute()).toBe('helloWorld');
});

test('View name', () => {
  const stratox = new Stratox();
  stratox.view({ viewName: myTestComponent }, {
    title: 'hello',
    desc: 'World',
  });
  expect(stratox.execute()).toBe('helloWorld');
});

test('Multiple views', () => {
  const stratox = new Stratox();
  stratox.view({ viewName1: myTestComponent }, {
    title: 'hello',
    desc: 'World',
  });

  stratox.view({ viewName2: myTestComponent }, {
    title: 'hello',
    desc: 'World',
  });
  expect(stratox.execute()).toBe('helloWorldhelloWorld');
});

test('Partials', () => {
  const stratox = new Stratox();
  stratox.view(myTestComponentPartial, {
    title: 'hello',
    desc: 'World',
  });
  expect(stratox.execute()).toBe('helloWorldhelloWorld');
});

test('Blocks', () => {
  const stratox = new Stratox();
  stratox.view(myTestComponentBlock, {
    title: 'hello',
    desc: 'World',
  });
  const response = stratox.execute();

  // The block's element id is "stratox-", a random string and the global view count
  const wrapper = /^<div id="stratox-[a-z0-9]*-\d+"><\/div>/;
  expect(response).toMatch(wrapper);
  expect(response.replace(wrapper, '')).toBe('helloWorld');
});

test('Pre loaded component', () => {
    const stratox = new Stratox();
    stratox.view("PreComponent", { title: "HasPreLoaded" });
    expect(stratox.execute()).toBe("HasPreLoaded");
  }
);

test('Async loaded component', async () => {
  const stratox = new Stratox();
  stratox.view("AsyncComponent", { title: "HasAsyncLoaded" });
  const response = await executeAndWait(stratox);
  expect(response).toBe("HasAsyncLoaded");
}, 1000);

test('Update view from a service provider', async () => {
  const stratox = new Stratox();
  stratox.container().set("count", 10);
  stratox.view(({ props, update, view, count }) => {
    if(props.test === 1) {
      update({ test: count });
    }

    if(props.test === 10) {
      props.test = 0;
      view.update((props) => {
        props.test = count+2;
      });
    }
    return props.test;
  }, { test: 1 });

  const response = await executeAndWait(stratox);
  expect(response).toBe("12");
}, 1000);


