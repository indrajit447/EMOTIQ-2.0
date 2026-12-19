import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const frontendDir = path.join(rootDir, 'frontend');
const adminDir = path.join(rootDir, 'admin');
const distCfDir = path.join(rootDir, 'dist-cf');

function run(cmd, cwd = rootDir, env = process.env) {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { cwd, stdio: 'inherit', env });
}

// Install subproject dependencies (including devDependencies like vite) if missing
if (!fs.existsSync(path.join(frontendDir, 'node_modules', '.bin', 'vite'))) {
  run('npm --prefix frontend install --include=dev');
}
if (!fs.existsSync(path.join(adminDir, 'node_modules', '.bin', 'vite'))) {
  run('npm --prefix admin install --include=dev');
}

// Force relative /api/* URLs so Cloudflare Worker (worker/index.js) proxies same-origin cookies
const sameOriginEnv = { ...process.env, VITE_API_URL: '' };

// Build user frontend (at /) and Super Admin console (at /admin/)
run('npm run build', frontendDir, sameOriginEnv);
run('npm run build -- --base=/admin/', adminDir, sameOriginEnv);

// Assemble combined dist-cf/ output
fs.rmSync(distCfDir, { recursive: true, force: true });
fs.mkdirSync(distCfDir, { recursive: true });

fs.cpSync(path.join(frontendDir, 'dist'), distCfDir, { recursive: true });
fs.cpSync(path.join(adminDir, 'dist'), path.join(distCfDir, 'admin'), { recursive: true });

// Ensure /favicon.ico never returns 404 on Cloudflare
const svgFavicon = path.join(distCfDir, 'favicon.svg');
const icoFavicon = path.join(distCfDir, 'favicon.ico');
if (fs.existsSync(svgFavicon) && !fs.existsSync(icoFavicon)) {
  // Minimal valid 16x16 ICO header + 1-color RGBA pixel mask fallback so /favicon.ico returns 200
  const icoHeader = Buffer.from([
    0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x20, 0x00,
    0x30, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00,
    // BITMAPINFOHEADER (40 bytes)
    0x28, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x02, 0x00, 0x00, 0x00, 0x01, 0x00,
    0x20, 0x00, 0x00, 0x00, 0x00, 0x00, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    // 1x1 BGRA pixel (#3578d4) + 4-byte AND mask
    0xd4, 0x78, 0x35, 0xff, 0x00, 0x00, 0x00, 0x00,
  ]);
  fs.writeFileSync(icoFavicon, icoHeader);
}

console.log('\nBuilt combined Cloudflare output in dist-cf/ (frontend at / and admin at /admin/).');
