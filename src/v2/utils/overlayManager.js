const NON_INTERACTIVE_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'LINK',
  'META',
  'TEMPLATE',
  'NOSCRIPT',
]);

let nextOverlayId = 1;
let scrollLockCount = 0;
let previousBodyOverflow = '';

const activeOverlayStack = [];
const activePortalStack = [];
const savedNodeStates = new Map();

export const supportsInert = () => (
  typeof HTMLElement !== 'undefined' && 'inert' in HTMLElement.prototype
);

const saveNodeState = (node) => {
  if (savedNodeStates.has(node)) return;
  savedNodeStates.set(node, {
    usedInert: supportsInert(),
    hadInert: Boolean(node.inert),
    ariaHidden: node.getAttribute('aria-hidden'),
  });
};

const applyNodeIsolation = (node) => {
  saveNodeState(node);
  const saved = savedNodeStates.get(node);
  if (saved.usedInert) {
    node.inert = true;
  } else {
    node.setAttribute('aria-hidden', 'true');
  }
};

const restoreNodeState = (node) => {
  const saved = savedNodeStates.get(node);
  if (!saved) return;
  if (saved.usedInert) {
    node.inert = saved.hadInert;
    if (!saved.hadInert) {
      node.removeAttribute('inert');
    }
  } else if (saved.ariaHidden === null) {
    node.removeAttribute('aria-hidden');
  } else {
    node.setAttribute('aria-hidden', saved.ariaHidden);
  }
  savedNodeStates.delete(node);
};

const syncInertBackground = () => {
  if (typeof document === 'undefined' || !document.body) return;

  if (activePortalStack.length === 0) {
    for (const node of Array.from(savedNodeStates.keys())) {
      restoreNodeState(node);
    }
    savedNodeStates.clear();
    return;
  }

  const topPortal = activePortalStack[activePortalStack.length - 1].element;
  const bodyChildren = Array.from(document.body.children);

  for (const child of bodyChildren) {
    if (NON_INTERACTIVE_TAGS.has(child.tagName)) continue;

    if (child === topPortal) {
      restoreNodeState(child);
    } else {
      applyNodeIsolation(child);
    }
  }
};

export const acquireScrollLock = () => {
  if (typeof document === 'undefined' || !document.body) {
    return () => {};
  }

  let released = false;
  if (scrollLockCount === 0) {
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  scrollLockCount += 1;

  return () => {
    if (released) return;
    released = true;
    scrollLockCount = Math.max(0, scrollLockCount - 1);
    if (scrollLockCount === 0 && typeof document !== 'undefined' && document.body) {
      document.body.style.overflow = previousBodyOverflow;
      previousBodyOverflow = '';
    }
  };
};

export const acquireInertBackground = (portalElement) => {
  if (typeof document === 'undefined' || !document.body || !portalElement) {
    return () => {};
  }

  const id = nextOverlayId++;
  let released = false;
  activePortalStack.push({ id, element: portalElement });
  syncInertBackground();

  return () => {
    if (released) return;
    released = true;
    const index = activePortalStack.findIndex((entry) => entry.id === id);
    if (index !== -1) {
      activePortalStack.splice(index, 1);
    }
    syncInertBackground();
  };
};

export const registerActiveOverlay = () => {
  const id = nextOverlayId++;
  let released = false;
  activeOverlayStack.push(id);

  return {
    id,
    isTopMost: () => (
      activeOverlayStack.length > 0 && activeOverlayStack[activeOverlayStack.length - 1] === id
    ),
    release: () => {
      if (released) return;
      released = true;
      const index = activeOverlayStack.indexOf(id);
      if (index !== -1) {
        activeOverlayStack.splice(index, 1);
      }
    },
  };
};

export const getOverlayManagerState = () => ({
  scrollLockCount,
  activePortalCount: activePortalStack.length,
  activeOverlayCount: activeOverlayStack.length,
});

export const resetOverlayManager = () => {
  for (const node of Array.from(savedNodeStates.keys())) {
    restoreNodeState(node);
  }
  savedNodeStates.clear();
  activePortalStack.length = 0;
  activeOverlayStack.length = 0;
  if (scrollLockCount > 0 && typeof document !== 'undefined' && document.body) {
    document.body.style.overflow = previousBodyOverflow;
  }
  scrollLockCount = 0;
  previousBodyOverflow = '';
};
