// node viewer/build.mjs  -> skills/data-city/scripts/viewer.html (needs: npm i three@0.170.0 esbuild)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
const here = import.meta.dirname, mods = process.env.CITY_MODULES || path.join(here, 'node_modules');
const esbuild = createRequire(path.join(mods, 'x.js'))('esbuild');
const r = await esbuild.build({ entryPoints: [path.join(here, 'main.js')], bundle: true, minify: true, write: false, format: 'iife', target: 'es2022', nodePaths: [mods], legalComments: 'inline' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const out = path.join(here, '../skills/data-city/scripts/viewer.html');
fs.writeFileSync(out, fs.readFileSync(path.join(here, 'index.html'), 'utf8').replace('/*APP*/', () => js)); console.log(out, fs.statSync(out).size);
