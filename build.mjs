// Bundles everything into one offline file: AllyVision.html (opens with a double-click).
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';

async function make() {
  const r = await build({
    entryPoints: ['src/main.js'], bundle: true, minify: true, write: false,
    format: 'iife', target: 'es2022', legalComments: 'none',
    loader: { '.bin': 'binary', '.webp': 'dataurl', '.hdr': 'binary' },
  });
  const [html, css] = await Promise.all([readFile('src/index.html', 'utf8'), readFile('src/style.css', 'utf8')]);
  const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
  const out = html.replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
  return out;
}

// --serve previews changes without touching the finished file.
if (!process.argv.includes('--serve')) {
  const out = await make();
  const file = process.argv[2] ?? 'AllyVision.html';
  await writeFile(file, out);
  console.log(`${file} ${(out.length / 1024).toFixed(0)} KB`);
} else {
  createServer(async (_req, res) => {
    try {
      const page = await make();
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(page);
    } catch (e) {
      res.writeHead(500, { 'content-type': 'text/plain' });
      res.end(String(e));
    }
  }).listen(5178, '127.0.0.1', () => console.log('http://localhost:5178'));
}
