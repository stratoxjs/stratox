/**
 * Stratox Morph
 * Author: Daniel Ronkainen
 * Description: Update an element to new HTML by changing only what differs, so focus, the
 *              cursor, typed text and scroll positions survive an update (V-10, D-043).
 * Copyright: Apache License 2.0
 */

const ELEMENT_NODE = 1;

/**
 * Is the node an element? Checked by nodeType, not instanceof (D-057).
 */
function isElement(node: Node): node is Element {
  return node.nodeType === ELEMENT_NODE;
}

/**
 * Make the content of `element` match `html`
 */
export function morphInto(element: Element, html: string): void {
  const template = element.ownerDocument.createElement('template');
  template.innerHTML = html;
  morphChildren(element, template.content);
}

/**
 * Make the children of `current` match the children of `wanted`, position by position.
 * Wanted nodes that are used are moved out of `wanted`, so a static list is walked.
 * @param  current  In the page
 * @param  wanted   Parsed from the new HTML
 */
function morphChildren(current: Node, wanted: Node): void {
  const wantedNodes = [...wanted.childNodes];
  wantedNodes.forEach((want, index) => {
    const node = current.childNodes[index];
    if (!node) {
      current.appendChild(want);
    } else if (isSameKind(node, want)) {
      morphNode(node, want);
    } else {
      current.replaceChild(want, node);
    }
  });
  while (current.childNodes.length > wantedNodes.length) {
    current.lastChild!.remove();
  }
}

/**
 * Can `node` be updated into `want`? Another tag, id or input type is another element.
 */
function isSameKind(node: Node, want: Node): boolean {
  if (node.nodeType !== want.nodeType || node.nodeName !== want.nodeName) {
    return false;
  }
  // Both have the same nodeType here
  if (!isElement(node) || !isElement(want)) {
    return true;
  }
  return node.id === want.id && node.getAttribute('type') === want.getAttribute('type');
}

/**
 * Update one node into `want`
 */
function morphNode(node: Node, want: Node): void {
  // isSameKind() checked that both have the same nodeType
  if (!isElement(node) || !isElement(want)) {
    // Text and comments
    if (node.nodeValue !== want.nodeValue) {
      node.nodeValue = want.nodeValue;
    }
    return;
  }
  // Read before the attributes change: the user's state is kept unless the markup changes it
  const valueChanged = node.getAttribute('value') !== want.getAttribute('value');
  const checkedChanged = node.hasAttribute('checked') !== want.hasAttribute('checked');
  const selectedChanged = node.hasAttribute('selected') !== want.hasAttribute('selected');
  syncAttributes(node, want);

  // The nodeName checks tell the form control; `as` passes that on to TypeScript (D-057)
  if (node.nodeName === 'INPUT') {
    const [input, wantedInput] = [node, want] as HTMLInputElement[];
    if (valueChanged) input.value = wantedInput.value;
    if (checkedChanged) input.checked = wantedInput.checked;
    return;
  }
  if (node.nodeName === 'OPTION' && selectedChanged) {
    const [option, wantedOption] = [node, want] as HTMLOptionElement[];
    option.selected = wantedOption.selected;
  }
  if (node.nodeName === 'TEXTAREA') {
    const [textarea, wantedTextarea] = [node, want] as HTMLTextAreaElement[];
    // The text inside a textarea is its value in the markup
    if (textarea.defaultValue !== wantedTextarea.defaultValue) {
      textarea.defaultValue = wantedTextarea.defaultValue;
      textarea.value = wantedTextarea.defaultValue;
    }
    return;
  }
  morphChildren(node, want);
}

/**
 * Give `node` exactly the attributes of `want`
 */
function syncAttributes(node: Element, want: Element): void {
  [...node.attributes].forEach(({ name }) => {
    if (!want.hasAttribute(name)) {
      node.removeAttribute(name);
    }
  });
  [...want.attributes].forEach(({ name, value }) => {
    if (node.getAttribute(name) !== value) {
      node.setAttribute(name, value);
    }
  });
}
