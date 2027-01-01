import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const sources = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });

// React Native keeps the first size it works out for a percentage flexBasis,
// even after its row's width changes, so Home's six cards could turn into six
// thin columns until the app restarted (#1011). A percentage width or minWidth
// is worked out again at each layout: use one of those. See GridMenuCardGrid.
it('has no percentage flexBasis, which React Native never updates (#1011)', () => {
  const files = ['app', 'components', 'constants', 'features', 'styles'].flatMap(sources);
  expect(files.length).toBeGreaterThan(100);
  const found = files.flatMap((file) =>
    // Without comments, which may explain it.
    [...readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '').matchAll(/flexBasis:[^,\n]*%[^,\n]*|flex: *['"`][^'"`]*%/g)].map(
      (match) => `${file}: ${match[0]}`,
    ),
  );
  expect(found).toEqual([]);
});
