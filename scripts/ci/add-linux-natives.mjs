#!/usr/bin/env node
// Prebuilt deploys from GitLab need two fixes so the output matches what Vercel's own linux x64 build
// machines produce. Two runners carry the "coop" tag and either can take the job: a macOS arm64 shell runner
// and a Docker runner (linux, node:24 image, arm64 on Apple silicon). Whatever the host:
//
// 1. Native binaries. `npm ci` installs the host's builds of the runtime native packages (@napi-rs/canvas
//    for the PDF renderer, sharp pulled in by Next). Vercel's functions cannot load a darwin or arm64 build:
//    the renderer would fail with "Cannot find module" and the read silently falls back to the whole PDF.
// 2. Architecture. `vercel build` stamps every function with the host's arch; production builds on Vercel
//    are "x86_64".
//
// On a linux x64 glibc host there is nothing to swap; only the arch is (re)set.
// Both steps run AFTER `vercel build`, because `vercel build` reinstalls dependencies itself and would wipe
// anything added to node_modules before it:
//   node scripts/ci/add-linux-natives.mjs              add the linux x64 builds to node_modules, at the paths
//                                                      and versions package-lock.json records (tarball from
//                                                      the lock's `resolved` URL, checked against `integrity`)
//   node scripts/ci/add-linux-natives.mjs --finalize   in every function: set x86_64, map the linux x64 package
//                                                      files in next to each host one, drop the host files;
//                                                      fails if a host package has no linux x64 build to swap in
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

// The package suffix npm picks for this host, e.g. darwin-arm64 or linux-arm64(-gnu).
const {platform, arch} = process;
if (platform === 'linux' && !process.report.getReport().header.glibcVersionRuntime) {
  throw new Error('musl (Alpine) hosts are not supported: use a glibc image such as node:24');
}
const host = `${platform}-${arch}`;

// Runtime native packages: linux x64 build -> the host build npm installs on the runner (same package on a
// linux x64 host, so those pairs drop out). Build-time natives (@next/swc, lightningcss, esbuild...) only run
// on the runner and are left alone.
const PAIRS = [
  ['@napi-rs/canvas-linux-x64-gnu', `@napi-rs/canvas-${host}${platform === 'linux' ? '-gnu' : ''}`],
  ['@img/sharp-linux-x64', `@img/sharp-${host}`],
  ['@img/sharp-libvips-linux-x64', `@img/sharp-libvips-${host}`],
].filter(([linux, hostPkg]) => linux !== hostPkg);
const escape = (t) => t.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const HOST_PKG = PAIRS.length ? new RegExp(`/(${PAIRS.map(([, h]) => escape(h)).join('|')})/`) : null;

async function install() {
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  let added = 0;
  for (const [path, meta] of Object.entries(lock.packages)) {
    const pair = PAIRS.find(([linux]) => path === `node_modules/${linux}` || path.endsWith(`/node_modules/${linux}`));
    if (!pair) continue;
    // Only where npm installed the host build of the same package (so the loader is in use here).
    const hostPath = path.slice(0, -pair[0].length) + pair[1];
    if (!existsSync(join(hostPath, 'package.json'))) continue;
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
      if (HOST_PKG?.test(p)) throw new Error(`${p}: ${host} binary copied into the function (expected filePathMap only)`);
    }
    // Each host package dir the function ships (top level and nested, e.g. under pdf-to-img).
    const hostDirs = new Map();
    for (const key of Object.keys(map)) {
      for (const [linux, hostPkg] of PAIRS) {
        const i = key.indexOf(`${hostPkg}/`);
        if (i >= 0) hostDirs.set(key.slice(0, i + hostPkg.length), key.slice(0, i) + linux);
      }
    }
    for (const [hostDir, linuxDir] of hostDirs) {
      if (!existsSync(join(linuxDir, 'package.json'))) {
        missing.push(`${dir}: ${linuxDir}`);
        continue;
      }
      for (const file of copiedFiles(linuxDir)) map[file] = file; // repo-relative, same as vercel build writes
      for (const key of Object.keys(map)) {
        if (key.startsWith(`${hostDir}/`)) {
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
  console.log(`ok (host ${host}): ${nodeFuncs} functions set to x86_64, ${swapped} ${host} packages swapped for linux x64 (${dropped} ${host} files dropped)`);
}

if (process.argv.includes('--finalize')) finalize();
else await install();
