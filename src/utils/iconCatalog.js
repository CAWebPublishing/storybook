/** Convert an IcoMoon selection.json catalog into generic picker icons. */
export function selectionIcons(selection) {
  if (!selection || !Array.isArray(selection.icons)) throw new Error('Icon catalog must be a selection.json object with an icons array.');
  const names = new Set();
  return selection.icons.map((entry) => {
    const name = entry?.properties?.name;
    const paths = entry?.icon?.paths;
    const width = entry?.icon?.width ?? 1024;
    if (typeof name !== 'string' || !name.trim() || names.has(name) ||
        !Array.isArray(paths) || !paths.length || !paths.every((path) => typeof path === 'string') ||
        typeof width !== 'number' || !Number.isFinite(width) || width <= 0) {
      throw new Error('Each selection.json icon requires a unique name, SVG paths, and a positive width.');
    }
    names.add(name);
    return { name, paths, width, tags: Array.isArray(entry.icon.tags)
      ? entry.icon.tags.filter((tag) => typeof tag === 'string') : [] };
  });
}
