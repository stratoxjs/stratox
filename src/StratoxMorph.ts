/**
 * Stratox Morph
 * Author: Daniel Ronkainen
 * Description: Update an element to new HTML by changing only what differs, so focus, the
 *              cursor, typed text and scroll positions survive an update (V-10, D-043).
 * Copyright: Apache License 2.0
 */

const ELEMENT_NODE = 1;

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
 * Here and in morphNode(), `as` tells TypeScript what the nodeType and nodeName checks found.
 */
function isSameKind(node: Node, want: Node): boolean {
  if (node.nodeType !== want.nodeType || node.nodeName !== want.nodeName) {
    return false;
  }
  if (node.nodeType !== ELEMENT_NODE) {
    return true;
  }
  return (node as Element).id === (want as Element).id && (node as Element).getAttribute('type') === (want as Element).getAttribute('type');
}

/**
 * Update one node into `want`
 */
function morphNode(node: Node, want: Node): void {
  if (node.nodeType !== ELEMENT_NODE) {
    // Text and comments
    if (node.nodeValue !== want.nodeValue) {
      node.nodeValue = want.nodeValue;
    }
    return;
  }
  // Read before the attributes change: the user's state is kept unless the markup changes it
  const valueChanged = (node as Element).getAttribute('value') !== (want as Element).getAttribute('value');
  const checkedChanged = (node as Element).hasAttribute('checked') !== (want as Element).hasAttribute('checked');
  const selectedChanged = (node as Element).hasAttribute('selected') !== (want as Element).hasAttribute('selected');
  syncAttributes(node as Element, want as Element);

  if (node.nodeName === 'INPUT') {
    if (valueChanged) (node as HTMLInputElement).value = (want as HTMLInputElement).value;
    if (checkedChanged) (node as HTMLInputElement).checked = (want as HTMLInputElement).checked;
    return;
  }
  if (node.nodeName === 'OPTION' && selectedChanged) {
    (node as HTMLOptionElement).selected = (want as HTMLOptionElement).selected;
  }
  if (node.nodeName === 'TEXTAREA') {
    // The text inside a textarea is its value in the markup
    if ((node as HTMLTextAreaElement).defaultValue !== (want as HTMLTextAreaElement).defaultValue) {
      (node as HTMLTextAreaElement).defaultValue = (want as HTMLTextAreaElement).defaultValue;
      (node as HTMLTextAreaElement).value = (want as HTMLTextAreaElement).defaultValue;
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
