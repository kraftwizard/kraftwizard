import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import postcss from 'postcss';
import autoprefixer from 'autoprefixer';
import cssnano from 'cssnano';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.join(__dirname, '../src');
const distDir = path.join(__dirname, '../dist');

// Ensure dist directory exists
if (!fs.existsSync(distDir)) {
  fs.mkdirSync(distDir, { recursive: true });
}

// Process each CSS file
const cssFiles = fs.readdirSync(srcDir).filter(file => file.endsWith('.css'));

async function buildCss(file) {
  const inputPath = path.join(srcDir, file);
  const outputPath = path.join(distDir, file);
  
  const css = fs.readFileSync(inputPath, 'utf8');
  
  const result = await postcss([
    autoprefixer,
    cssnano({ preset: 'default' }),
  ]).process(css, {
    from: inputPath,
    to: outputPath,
  });
  
  fs.writeFileSync(outputPath, result.css);
  console.log(`Built: ${file}`);
}

// Copy JS files and the hand-written declaration alongside them. `package.json`
// points `types` at dist/index.d.ts; before this the file simply did not exist,
// so the package published untyped into a TypeScript-first ecosystem.
const jsFiles = fs
  .readdirSync(srcDir)
  .filter((file) => file.endsWith('.js') || file.endsWith('.d.ts'));
for (const file of jsFiles) {
  fs.copyFileSync(path.join(srcDir, file), path.join(distDir, file));
  console.log(`Copied: ${file}`);
}

// Build all CSS files
Promise.all(cssFiles.map(buildCss))
  .then(() => console.log('Theme build complete!'))
  .catch(err => {
    console.error('Build error:', err);
    process.exit(1);
  });

