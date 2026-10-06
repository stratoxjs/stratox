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
 * @param  {Element} element
 * @param  {string}  html
 * @return {void}
 */
export function morphInto(element, html) {
  const template = element.ownerDocument.createElement('template');
  template.innerHTML = html;
  morphChildren(element, template.content);
}

/**
 * Make the children of `current` match the children of `wanted`, position by position.
 * Wanted nodes that are used are moved out of `wanted`, so a static list is walked.
 * @param  {Node} current  In the page
 * @param  {Node} wanted   Parsed from the new HTML
 * @return {void}
 */
function morphChildren(current, wanted) {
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
    current.lastChild.remove();
  }
}

/**
 * Can `node` be updated into `want`? Another tag, id or input type is another element.
 * @param  {Node} node
 * @param  {Node} want
 * @return {boolean}
 */
function isSameKind(node, want) {
  if (node.nodeType !== want.nodeType || node.nodeName !== want.nodeName) {
    return false;
  }
  if (node.nodeType !== ELEMENT_NODE) {
    return true;
  }
  return node.id === want.id && node.getAttribute('type') === want.getAttribute('type');
}

/**
 * Update one node into `want`
 * @param  {Node} node
 * @param  {Node} want
 * @return {void}
 */
function morphNode(node, want) {
  if (node.nodeType !== ELEMENT_NODE) {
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

  if (node.nodeName === 'INPUT') {
    if (valueChanged) node.value = want.value;
    if (checkedChanged) node.checked = want.checked;
    return;
  }
  if (node.nodeName === 'OPTION' && selectedChanged) {
    node.selected = want.selected;
  }
  if (node.nodeName === 'TEXTAREA') {
    // The text inside a textarea is its value in the markup
    if (node.defaultValue !== want.defaultValue) {
      node.defaultValue = want.defaultValue;
      node.value = want.defaultValue;
    }
    return;
  }
  morphChildren(node, want);
}

/**
 * Give `node` exactly the attributes of `want`
 * @param  {Element} node
 * @param  {Element} want
 * @return {void}
 */
function syncAttributes(node, want) {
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
