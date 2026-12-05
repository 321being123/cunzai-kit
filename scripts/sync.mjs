// 一键同步已构建产物到下游消费项目（含 SHA256 清单，配合下游防篡改门禁）
// 用法：
//   node scripts/sync.mjs site [--target D:\Users\存在小站\portfolio-server]
//   node scripts/sync.mjs csb  [--target D:\Users\chaishubang]
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function getGitHeadShort() {
  try {
    return execSync('git rev-parse --short HEAD', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8').trim();
  } catch {
    return 'uncommitted';
  }
}

function parseArgs(argv) {
  const mode = argv[2];
  let target = null;
  for (let i = 3; i < argv.length; i++) {
    if (argv[i] === '--target' && argv[i + 1]) {
      target = argv[i + 1];
      i += 1;
    }
  }
  return { mode, target };
}

function ensureBuilt() {
  if (!fs.existsSync(path.join(DIST, 'manifest.json'))) {
    execSync('node scripts/build.mjs', { cwd: ROOT, stdio: 'inherit' });
  }
}

function syncToSite(siteRoot) {
  ensureBuilt();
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
    const src = path.join(DIST, srcRel);
    const dst = path.join(outDir, dstName);
    fs.copyFileSync(src, dst);
    files[dstName] = {
      bytes: fs.statSync(dst).size,
      sha256: sha256File(dst),
    };
  }

  const manifest = {
    package: pkg.name,
    version: pkg.version,
    upstreamRepo: 'https://github.com/321being123/cunzaimarkdown',
    gitCommit: getGitHeadShort(),
    syncedAt: new Date().toISOString(),
    files,
  };
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`已同步 ${pkg.name} v${pkg.version} (${manifest.gitCommit}) 到存在小站：${outDir}`);
}

function syncToCsb(csbRoot) {
  ensureBuilt();
  const vendorDir = path.join(csbRoot, 'frontend', 'vendor', 'cunzaimarkdown');
  fs.mkdirSync(vendorDir, { recursive: true });

  const packOut = execSync('npm.cmd pack --pack-destination "' + vendorDir + '"', {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'inherit'],
  }).toString('utf8').trim().split(/\r?\n/).pop().trim();

  const packedPath = path.join(vendorDir, packOut);
  const stableTgz = path.join(vendorDir, 'cunzaimarkdown.tgz');
  if (packedPath !== stableTgz) {
    if (fs.existsSync(stableTgz)) fs.unlinkSync(stableTgz);
    fs.renameSync(packedPath, stableTgz);
  }

  const files = {
    'cunzaimarkdown.tgz': {
      bytes: fs.statSync(stableTgz).size,
      sha256: sha256File(stableTgz),
    },
  };
  const manifest = {
    package: pkg.name,
    version: pkg.version,
    upstreamRepo: 'https://github.com/321being123/cunzaimarkdown',
    gitCommit: getGitHeadShort(),
    syncedAt: new Date().toISOString(),
    files,
  };
  fs.writeFileSync(path.join(vendorDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`已同步 ${pkg.name} v${pkg.version} (${manifest.gitCommit}) 到拆书帮：${vendorDir}`);
}

const { mode, target } = parseArgs(process.argv);
if (mode === 'site') {
  syncToSite(target || 'D:\\Users\\存在小站\\portfolio-server');
} else if (mode === 'csb') {
  syncToCsb(target || 'D:\\Users\\chaishubang');
} else {
  console.error('用法：node scripts/sync.mjs <site|csb> [--target <路径>]');
  process.exit(1);
}
