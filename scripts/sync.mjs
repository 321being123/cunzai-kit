// 一键同步 Monorepo 子包产物到下游消费项目（含 SHA256 清单，配合下游防篡改门禁）
// 用法：
//   node scripts/sync.mjs site [--target D:\Users\存在小站\portfolio-server] [--pkg markdown|table-layout|all]
//   node scripts/sync.mjs csb  [--target D:\Users\chaishubang] [--pkg all|markdown|table-layout]
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function getGitHeadShort() {
  try {
    return execSync('git rev-parse --short HEAD', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString('utf8')
      .trim();
  } catch {
    return 'uncommitted';
  }
}

function parseArgs(argv) {
  const mode = argv[2];
  let target = null;
  let pkgFilter = null;
  for (let i = 3; i < argv.length; i += 1) {
    if (argv[i] === '--target' && argv[i + 1]) {
      target = argv[i + 1];
      i += 1;
    } else if (argv[i] === '--pkg' && argv[i + 1]) {
      pkgFilter = argv[i + 1];
      i += 1;
    }
  }
  return { mode, target, pkgFilter };
}

function ensureBuilt(pkgDirName) {
  const manifestPath = path.join(ROOT, 'packages', pkgDirName, 'dist', 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    execSync(`node scripts/build.mjs ${pkgDirName}`, { cwd: ROOT, stdio: 'inherit' });
  }
}

function syncMarkdownToSite(siteRoot) {
  ensureBuilt('markdown');
  const pkgRoot = path.join(ROOT, 'packages', 'markdown');
  const dist = path.join(pkgRoot, 'dist');
  const pkg = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
  const outDir = path.join(siteRoot, 'public', 'vendor', 'cunzaimarkdown');
  fs.mkdirSync(outDir, { recursive: true });

  const copyPairs = [
    ['bundle/reader.iife.min.js', 'reader.iife.min.js'],
    ['bundle/editor.iife.min.js', 'editor.iife.min.js'],
    ['bundle/katex-mathml.iife.min.js', 'katex-mathml.iife.min.js'],
    ['css/reader.css', 'reader.css'],
    ['css/editor.css', 'editor.css'],
    ['cjs/core.cjs', 'core.cjs'],
    ['LICENSE.txt', 'LICENSE.txt'],
  ];

  const files = {};
  for (const [srcRel, dstName] of copyPairs) {
    const src = path.join(dist, srcRel);
    const dst = path.join(outDir, dstName);
    fs.copyFileSync(src, dst);
    files[dstName] = { bytes: fs.statSync(dst).size, sha256: sha256File(dst) };
  }

  const manifest = {
    package: pkg.name,
    version: pkg.version,
    upstreamRepo: 'https://github.com/321being123/cunzaimarkdown',
    monorepoPackage: 'packages/markdown',
    gitCommit: getGitHeadShort(),
    syncedAt: new Date().toISOString(),
    files,
  };
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`已同步 ${pkg.name} v${pkg.version} (${manifest.gitCommit}) 到存在小站：${outDir}`);
}

function syncTableLayoutToSite(siteRoot) {
  ensureBuilt('table-layout');
  const pkgRoot = path.join(ROOT, 'packages', 'table-layout');
  const dist = path.join(pkgRoot, 'dist');
  const pkg = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
  const outDir = path.join(siteRoot, 'public', 'vendor', 'cunzai-table-layout');
  fs.mkdirSync(outDir, { recursive: true });

  const copyPairs = [
    ['bundle/table-layout.iife.min.js', 'table-layout.iife.min.js'],
    ['css/table.css', 'table.css'],
    ['LICENSE.txt', 'LICENSE.txt'],
  ];

  const files = {};
  for (const [srcRel, dstName] of copyPairs) {
    const src = path.join(dist, srcRel);
    const dst = path.join(outDir, dstName);
    fs.copyFileSync(src, dst);
    files[dstName] = { bytes: fs.statSync(dst).size, sha256: sha256File(dst) };
  }

  const manifest = {
    package: pkg.name,
    version: pkg.version,
    upstreamRepo: 'https://github.com/321being123/cunzaimarkdown',
    monorepoPackage: 'packages/table-layout',
    gitCommit: getGitHeadShort(),
    syncedAt: new Date().toISOString(),
    files,
  };
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`已同步 ${pkg.name} v${pkg.version} (${manifest.gitCommit}) 到存在小站：${outDir}`);
}

function syncPackageTarballToCsb(csbRoot, pkgDirName) {
  ensureBuilt(pkgDirName);
  const pkgRoot = path.join(ROOT, 'packages', pkgDirName);
  const pkg = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
  const vendorDir = path.join(csbRoot, 'frontend', 'vendor', pkg.name);
  fs.mkdirSync(vendorDir, { recursive: true });

  const packOut = execSync('npm.cmd pack --pack-destination "' + vendorDir + '"', {
    cwd: pkgRoot,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
    .toString('utf8')
    .trim()
    .split(/\r?\n/)
    .pop()
    .trim();

  const packedPath = path.join(vendorDir, packOut);
  const stableTgzName = `${pkg.name}.tgz`;
  const stableTgz = path.join(vendorDir, stableTgzName);
  if (packedPath !== stableTgz) {
    if (fs.existsSync(stableTgz)) fs.unlinkSync(stableTgz);
    fs.renameSync(packedPath, stableTgz);
  }

  const files = {
    [stableTgzName]: {
      bytes: fs.statSync(stableTgz).size,
      sha256: sha256File(stableTgz),
    },
  };
  const manifest = {
    package: pkg.name,
    version: pkg.version,
    upstreamRepo: 'https://github.com/321being123/cunzaimarkdown',
    monorepoPackage: `packages/${pkgDirName}`,
    gitCommit: getGitHeadShort(),
    syncedAt: new Date().toISOString(),
    files,
  };
  fs.writeFileSync(path.join(vendorDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`已同步 ${pkg.name} v${pkg.version} (${manifest.gitCommit}) 到拆书帮：${vendorDir}`);
}

const { mode, target, pkgFilter } = parseArgs(process.argv);
if (mode === 'site') {
  const siteRoot = target || 'D:\\Users\\存在小站\\portfolio-server';
  const which = pkgFilter || 'markdown';
  if (which === 'all' || which === 'markdown') syncMarkdownToSite(siteRoot);
  if (which === 'all' || which === 'table-layout') syncTableLayoutToSite(siteRoot);
} else if (mode === 'csb') {
  const csbRoot = target || 'D:\\Users\\chaishubang';
  const which = pkgFilter || 'all';
  if (which === 'all' || which === 'table-layout') syncPackageTarballToCsb(csbRoot, 'table-layout');
  if (which === 'all' || which === 'markdown') syncPackageTarballToCsb(csbRoot, 'markdown');
} else {
  console.error('用法：node scripts/sync.mjs <site|csb> [--target <路径>] [--pkg all|markdown|table-layout]');
  process.exit(1);
}
