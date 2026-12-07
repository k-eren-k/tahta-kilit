export function createKeyedList(container, { key, create }) {
  const entries = new Map();

  function remove(id, entry) {
    if (entry.destroy) entry.destroy();
    entry.node.remove();
    entries.delete(id);
  }

  return {
    set(items) {
      const seen = new Set();
      let reference = container.firstChild;
      for (const item of items) {
        const id = key(item);
        let entry = entries.get(id);
        if (!entry) {
          entry = create(item);
          entries.set(id, entry);
        }
        entry.update(item);
        seen.add(id);
        if (entry.node === reference) reference = reference.nextSibling;
        else container.insertBefore(entry.node, reference);
      }
      for (const [id, entry] of [...entries]) if (!seen.has(id)) remove(id, entry);
    },
    clear() {
      for (const [id, entry] of [...entries]) remove(id, entry);
    },
    size: () => entries.size,
  };
}
