/**
 * LIFO Back Stack for Android Hardware Back & Escape handling.
 * Topmost open sheet/modal always handles back before root navigation.
 */

const stack = [];

export const backStack = {
  push(id, closeFn) {
    if (!id || typeof closeFn !== 'function') return;
    const idx = stack.findIndex(item => item.id === id);
    if (idx >= 0) stack.splice(idx, 1);
    stack.push({ id, closeFn });
  },

  remove(id) {
    const idx = stack.findIndex(item => item.id === id);
    if (idx >= 0) stack.splice(idx, 1);
  },

  popTop() {
    if (stack.length === 0) return false;
    const top = stack[stack.length - 1];
    try {
      top.closeFn();
    } catch {}
    return true;
  },

  isTop(id) {
    return stack.length > 0 && stack[stack.length - 1].id === id;
  },

  get size() {
    return stack.length;
  },
};
