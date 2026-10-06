// @vitest-environment happy-dom
import {
  beforeEach, describe, expect, test,
} from 'vitest';
import { Stratox, html } from '../src/index';
import { morphInto } from '../src/StratoxMorph';

// V-10 (D-043): an update changes only what differs, so focus, the cursor and typed
// text survive it. Real-browser tests for focus and the cursor are in spec/browser/.

let root;

beforeEach(() => {
  document.body.innerHTML = '<div id="root"></div>';
  root = document.getElementById('root');
});

/**
 * Wait for the timers stratox uses (onload, propagation protection).
 * @return {Promise<void>}
 */
function nextTick() {
  return new Promise((resolve) => { setTimeout(resolve, 0); });
}

describe('morphInto', () => {
  test('changed text is written into the same text node and element', () => {
    root.innerHTML = '<p class="a">old</p>';
    const paragraph = root.firstChild;
    const text = paragraph.firstChild;

    morphInto(root, '<p class="a">new</p>');

    expect(root.innerHTML).toBe('<p class="a">new</p>');
    expect(root.firstChild).toBe(paragraph);
    expect(paragraph.firstChild).toBe(text);
  });

  test('attributes are added, changed and removed', () => {
    root.innerHTML = '<a href="/old" title="t" data-x="1">link</a>';
    const link = root.firstChild;

    morphInto(root, '<a href="/new" class="c">link</a>');

    expect(root.firstChild).toBe(link);
    expect(root.innerHTML).toBe('<a href="/new" class="c">link</a>');
  });

  test('new children are added and children that are gone are removed', () => {
    root.innerHTML = '<ul><li>1</li><li>2</li><li>3</li></ul>';
    const first = root.querySelector('li');

    morphInto(root, '<ul><li>1</li><li>two</li></ul><p>after</p>');

    expect(root.innerHTML).toBe('<ul><li>1</li><li>two</li></ul><p>after</p>');
    expect(root.querySelector('li')).toBe(first);
  });

  test('another tag, id or input type replaces the element', () => {
    root.innerHTML = '<p>a</p><div id="one">b</div><input type="text">';
    const [paragraph, div, input] = root.children;

    morphInto(root, '<section>a</section><div id="two">b</div><input type="checkbox">');

    expect(root.children[0]).not.toBe(paragraph);
    expect(root.children[1]).not.toBe(div);
    expect(root.children[2]).not.toBe(input);
    expect(root.innerHTML).toBe('<section>a</section><div id="two">b</div><input type="checkbox">');
  });

  test('a typed value is kept when the markup value did not change', () => {
    root.innerHTML = '<input name="q" value=""><span>0</span>';
    const input = root.querySelector('input');
    input.value = 'typed';

    morphInto(root, '<input name="q" value=""><span>1</span>');

    expect(root.querySelector('input')).toBe(input);
    expect(input.value).toBe('typed');
    expect(root.querySelector('span').textContent).toBe('1');
  });

  test('a changed markup value replaces the typed one', () => {
    root.innerHTML = '<input name="q" value="a">';
    const input = root.querySelector('input');
    input.value = 'typed';

    morphInto(root, '<input name="q" value="b">');

    expect(input.value).toBe('b');
    expect(input.getAttribute('value')).toBe('b');
  });

  test('a checkbox the user changed keeps its state unless the markup changes checked', () => {
    root.innerHTML = '<input type="checkbox" name="a"><input type="checkbox" name="b">';
    const [kept, changed] = root.querySelectorAll('input');
    kept.checked = true;
    changed.checked = true;

    morphInto(root, '<input type="checkbox" name="a"><input type="checkbox" name="b" checked>');
    morphInto(root, '<input type="checkbox" name="a"><input type="checkbox" name="b">');

    expect(kept.checked).toBe(true);
    expect(changed.checked).toBe(false);
  });

  test('a textarea keeps its typed text unless the markup text changes', () => {
    root.innerHTML = '<textarea>a</textarea>';
    const textarea = root.querySelector('textarea');
    textarea.value = 'typed';

    morphInto(root, '<textarea>a</textarea>');
    expect(textarea.value).toBe('typed');

    morphInto(root, '<textarea>b</textarea>');
    expect(root.querySelector('textarea')).toBe(textarea);
    expect(textarea.value).toBe('b');
  });

  test('a select keeps the picked option unless the markup changes selected', () => {
    root.innerHTML = '<select><option value="a">A</option><option value="b">B</option></select>';
    const select = root.querySelector('select');
    select.value = 'b';

    morphInto(root, '<select><option value="a">A</option><option value="b">B</option></select>');
    expect(select.value).toBe('b');

    morphInto(root, '<select><option value="a" selected>A</option><option value="b">B</option></select>');
    expect(select.value).toBe('a');
  });
});

describe('a view that updates', () => {
  test('keeps its elements, focus and typed text (V-10)', async () => {
    const stratox = new Stratox('#root');
    const item = stratox.view(function SearchBox({ props }) {
      return html`<input name="q"><p>${props.hits} hits</p>`;
    }, { hits: 0 });
    stratox.execute();
    await nextTick();
    const input = root.querySelector('input');
    input.focus();
    input.value = 'stra';

    item.set({ hits: 3 }).update();

    expect(root.querySelector('input')).toBe(input);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('stra');
    expect(root.querySelector('p').textContent).toBe('3 hits');
  });

  test('with morph false, an update replaces the elements as before (D-043)', async () => {
    const app = Stratox.createApp({ morph: false });
    const stratox = new Stratox('#root', app);
    const item = stratox.view(function ReplacedBox({ props }) {
      return html`<input name="q"><p>${props.hits}</p>`;
    }, { hits: 0 });
    stratox.execute();
    await nextTick();
    const input = root.querySelector('input');
    input.value = 'lost';

    item.set({ hits: 1 }).update();

    expect(root.querySelector('input')).not.toBe(input);
    expect(root.querySelector('input').value).toBe('');
  });

  test('morph is on by default', () => {
    expect(Stratox.createApp().getConfigs('morph')).toBe(true);
    expect(Stratox.getConfigs('morph')).toBe(true);
  });
});
