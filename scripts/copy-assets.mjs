#!/usr/bin/env node
/**
 * Copy the graphical app's static files next to the compiled server.
 * `out/webui/page.html` reads `app.js` and `styles.css` from its own folder at runtime.
 */
import { copyFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const from = path.join('src', 'webui');
const to = path.join('out', 'webui');
mkdirSync(to, { recursive: true });
for (const f of ['page.html', 'app.js', 'styles.css']) copyFileSync(path.join(from, f), path.join(to, f));
console.log('[sightline] copied the graphical app assets to out/webui');
