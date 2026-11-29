// Renders the Phosphor tab-bar icons to template PNGs for NativeTabs (iOS can't take SVG components).
// Run: node scripts/build-tab-icons.mjs   (macOS: uses `sips` to rasterize)
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ICONS = { home: 'House', chat: 'ChatCircleDots', track: 'ChartLineUp', profile: 'User' };
const WEIGHTS = { regular: '', fill: '-fill' };
const POINTS = 28; // canvas size in pt; Phosphor glyphs fill ~75% of it
const OUT = 'assets/tab-icons';

function paths(component, weight) {
  const src = readFileSync(`node_modules/phosphor-react-native/lib/module/defs/${component}.js`, 'utf8');
  const start = src.indexOf(`['${weight}',`);
  if (start < 0) throw new Error(`${component} has no ${weight} weight`);
  const end = src.indexOf("['", start + 2);
  const block = src.slice(start, end < 0 ? undefined : end);
  return [...block.matchAll(/d: "([^"]+)"/g)].map((m) => m[1]);
}

mkdirSync(OUT, { recursive: true });
const tmp = join(tmpdir(), 'tab-icons');
mkdirSync(tmp, { recursive: true });
for (const [name, component] of Object.entries(ICONS)) {
  for (const [weight, suffix] of Object.entries(WEIGHTS)) {
    const d = paths(component, weight);
    for (const scale of [1, 2, 3]) {
      const px = POINTS * scale;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 256 256">${d
        .map((p) => `<path fill="#000" d="${p}"/>`)
        .join('')}</svg>`;
      const svgFile = join(tmp, `${name}${suffix}.svg`);
      writeFileSync(svgFile, svg);
      const file = `${OUT}/${name}${suffix}${scale > 1 ? `@${scale}x` : ''}.png`;
      execFileSync('sips', ['-s', 'format', 'png', svgFile, '--out', file], { stdio: 'ignore' });
    }
  }
}
rmSync(tmp, { recursive: true, force: true });
console.log(`tab icons written to ${OUT}`);
