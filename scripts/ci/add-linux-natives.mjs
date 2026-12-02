#!/usr/bin/env node
// Prebuilt deploys from the GitLab runner, a macOS arm64 shell runner, need two fixes so the output
// matches what Vercel's own linux x64 build machines produce:
//
// 1. Native binaries. `npm ci` on the Mac installs darwin-arm64 builds of the runtime native packages
//    (@napi-rs/canvas for the PDF renderer, sharp pulled in by Next). Vercel's functions cannot load them:
//    the renderer would fail with "Cannot find module" and the read silently falls back to the whole PDF.
// 2. Architecture. `vercel build` stamps every function with the host's arch ("arm64"); production builds
//    on Vercel are "x86_64".
//
// Both steps run AFTER `vercel build`, because `vercel build` reinstalls dependencies itself and would wipe
// anything added to node_modules before it:
//   node scripts/ci/add-linux-natives.mjs              add the linux x64 builds to node_modules, at the paths
//                                                      and versions package-lock.json records (tarball from
//                                                      the lock's `resolved` URL, checked against `integrity`)
//   node scripts/ci/add-linux-natives.mjs --finalize   in every function: set x86_64, map the linux package
//                                                      files in next to each darwin one, drop the darwin files;
//                                                      fails if a darwin package has no linux build to swap in
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

// Runtime native packages: linux x64 build -> the darwin arm64 build npm installs on the runner.
// Build-time natives (@next/swc, lightningcss, esbuild...) only run on the runner and are left alone.
const PAIRS = [
  ['@napi-rs/canvas-linux-x64-gnu', '@napi-rs/canvas-darwin-arm64'],
  ['@img/sharp-linux-x64', '@img/sharp-darwin-arm64'],
  ['@img/sharp-libvips-linux-x64', '@img/sharp-libvips-darwin-arm64'],
];
const DARWIN = /\/(@napi-rs\/canvas|@img\/sharp|@img\/sharp-libvips)-darwin-arm64\//;

async function install() {
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  let added = 0;
  for (const [path, meta] of Object.entries(lock.packages)) {
    const pair = PAIRS.find(([linux]) => path === `node_modules/${linux}` || path.endsWith(`/node_modules/${linux}`));
    if (!pair) continue;
    // Only where npm installed the darwin build of the same package (so the loader is in use here).
    const darwinPath = path.slice(0, -pair[0].length) + pair[1];
    if (!existsSync(join(darwinPath, 'package.json'))) continue;
    const pkgJson = join(path, 'package.json');
    if (existsSync(pkgJson) && JSON.parse(readFileSync(pkgJson, 'utf8')).version === meta.version) {
      console.log(`ok ${path}@${meta.version} (already present)`);
      added += 1;
      continue;
    }
    const res = await fetch(meta.resolved);
    if (!res.ok) throw new Error(`download ${meta.resolved}: HTTP ${res.status}`);
    const tgz = Buffer.from(await res.arrayBuffer());
    const [algo, expected] = meta.integrity.split('-');
    if (createHash(algo).update(tgz).digest('base64') !== expected) throw new Error(`integrity mismatch for ${path}@${meta.version}`);
    mkdirSync(path, {recursive: true});
    execFileSync('tar', ['-xzf', '-', '--strip-components=1', '-C', path], {input: tgz});
    console.log(`added ${path}@${meta.version} (${(tgz.length / 1e6).toFixed(1)} MB)`);
    added += 1;
  }
  if (!existsSync('node_modules/@napi-rs/canvas-linux-x64-gnu/package.json')) {
    throw new Error('@napi-rs/canvas-linux-x64-gnu was not added: check package-lock.json');
  }
  console.log(`${added} linux x64 native packages in place`);
}

function funcDirs(root) {
  const out = [];
  for (const name of readdirSync(root)) {
    const p = join(root, name);
    const st = lstatSync(p);
    if (st.isSymbolicLink() || !st.isDirectory()) continue; // symlinked .func dirs share their target's config
    if (name.endsWith('.func')) out.push(p);
    else out.push(...funcDirs(p));
  }
  return out;
}

function copiedFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = lstatSync(p);
    if (st.isDirectory()) out.push(...copiedFiles(p));
    else out.push(p);
  }
  return out;
}

function finalize() {
  const root = '.vercel/output/functions';
  if (!existsSync(root)) throw new Error(`${root} not found: run vercel build first`);
  let nodeFuncs = 0;
  let dropped = 0;
  let swapped = 0;
  const missing = [];
  for (const dir of funcDirs(root)) {
    const cfgPath = join(dir, '.vc-config.json');
    if (!existsSync(cfgPath)) continue;
    const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
    if (!String(cfg.runtime ?? '').startsWith('nodejs')) continue; // edge middleware has no arch
    nodeFuncs += 1;
    cfg.architecture = 'x86_64';
    const map = (cfg.filePathMap ??= {});
    for (const p of copiedFiles(dir)) {
      if (DARWIN.test(p)) throw new Error(`${p}: darwin binary copied into the function (expected filePathMap only)`);
    }
    // Each darwin package dir the function ships (top level and nested, e.g. under pdf-to-img).
    const darwinDirs = new Map();
    for (const key of Object.keys(map)) {
      for (const [linux, darwin] of PAIRS) {
        const i = key.indexOf(`${darwin}/`);
        if (i >= 0) darwinDirs.set(key.slice(0, i + darwin.length), key.slice(0, i) + linux);
      }
    }
    for (const [darwinDir, linuxDir] of darwinDirs) {
      if (!existsSync(join(linuxDir, 'package.json'))) {
        missing.push(`${dir}: ${linuxDir}`);
        continue;
      }
      for (const file of copiedFiles(linuxDir)) map[file] = file; // repo-relative, same as vercel build writes
      for (const key of Object.keys(map)) {
        if (key.startsWith(`${darwinDir}/`)) {
          delete map[key];
          dropped += 1;
        }
      }
      swapped += 1;
    }
    writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
  }
  if (nodeFuncs === 0) throw new Error('no Node.js functions found in the build output');
  if (missing.length) throw new Error(`linux x64 native build missing (run without --finalize first):\n  ${missing.join('\n  ')}`);
  console.log(`ok: ${nodeFuncs} functions set to x86_64, ${swapped} darwin packages swapped for linux x64 (${dropped} darwin files dropped)`);
}

if (process.argv.includes('--finalize')) finalize();
else await install();
