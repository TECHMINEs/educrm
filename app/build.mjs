import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { build } from 'rolldown'
import { writeGuides } from './guides.mjs'

/**
 * Packs EduCRM as a program:  npm run app            for this computer, the office
 *                             npm run app -- --training    the training office, a program of its own
 *                             npm run app -- --win         for Windows
 *                             npm run app -- --out <folder>
 * Once before: npm install --prefix app (it fetches Electron and the packer). EDUCRM_APP_TOOLS can name another node_modules that has them.
 */
const root = resolve(import.meta.dirname, '..'),
  has = (f) => process.argv.includes(f),
  after = (f) => (has(f) ? process.argv[process.argv.indexOf(f) + 1] : undefined),
  training = has('--training'),
  tools = resolve(process.env.EDUCRM_APP_TOOLS ?? join(root, 'app/node_modules')),
  out = resolve(after('--out') ?? join(root, 'app/release')),
  stage = join(out, training ? 'stage-training' : 'stage-office'),
  version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version,
  name = training ? 'EduCRM Training' : 'EduCRM Office'
if (!existsSync(join(tools, 'electron-builder'))) {
  console.error('The packer is missing. Once: npm install --prefix app')
  process.exit(1)
}
const run = (...args) => {
  const r = spawnSync(process.execPath, args, { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] })
  if (r.status) process.exit(r.status)
}
run('node_modules/vite/bin/vite.js', 'build', '-c', 'web/vite.config.ts', ...(training ? ['--mode', 'training'] : []))
for (const d of ['office', 'web', 'fonts', 'icons']) mkdirSync(join(stage, d), { recursive: true })
cpSync(join(root, training ? 'dist-training' : 'dist'), join(stage, 'web'), { recursive: true })
for (const f of ['main.mjs', 'preload.cjs', 'start.html', 'start.js', 'start.css'])
  cpSync(join(root, 'app', f), join(stage, f))
for (const f of ['inter', 'manrope'])
  for (const x of ['.woff2', '-license.txt']) cpSync(join(root, 'web/src/fonts', f + x), join(stage, 'fonts', f + x))
for (const f of ['tray.png', 'mark.svg', 'arches.svg']) cpSync(join(root, 'app/icons', f), join(stage, 'icons', f))
writeGuides(root, join(stage, 'guides'))
writeFileSync(join(stage, 'edition.json'), JSON.stringify({ training }))
// In the program for an office, the parts for training are not merely switched off. They are not in it.
const spare = /(?:^|\/)(?:practice-day|specimen|attacks|seed|practice-reply)\.ts$/
await build({
  input: join(root, 'server/main.ts'),
  platform: 'node',
  output: {
    dir: join(stage, 'office'),
    format: 'esm',
    entryFileNames: 'main.mjs',
    chunkFileNames: '[name]-[hash].mjs',
    minify: false,
  },
  plugins: training
    ? []
    : [{ name: 'office-only', resolveId: (id) => (spare.test(id) ? join(root, 'core/training-off.ts') : null) }],
  logLevel: 'silent',
})
writeFileSync(
  join(stage, 'package.json'),
  JSON.stringify({
    name: training ? 'educrm-training' : 'educrm-office',
    productName: name,
    version,
    description: 'The admissions desk as a program of its own',
    author: 'Pranav Jangid',
    type: 'module',
    main: 'main.mjs',
  }),
)
const electron = join(tools, 'electron/dist'),
  local = existsSync(electron) && !has('--win')
const config = {
  appId: training ? 'com.educrm.training' : 'com.educrm.office',
  productName: name,
  copyright: 'Pranav Jangid',
  directories: { output: join(out, training ? 'training' : 'office') },
  electronVersion: JSON.parse(readFileSync(join(tools, 'electron/package.json'), 'utf8')).version,
  ...(local ? { electronDist: electron } : {}),
  files: ['**/*'],
  asar: true,
  npmRebuild: false,
  publish: null,
  electronLanguages: ['en', 'en-GB', 'en-US', 'hi'],
  // The program is only itself: it can't be started as a bare Node, takes no switches from outside, and runs nothing but its own sealed package.
  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
  },
  mac: {
    icon: join(root, 'app/icons', training ? 'training.icns' : 'office.icns'),
    category: 'public.app-category.business',
    target: [{ target: 'zip', arch: [process.arch] }],
    // Signed for the computer that packed it. For other people's computers a developer's certificate has to stand here.
    identity: '-',
    hardenedRuntime: false,
    gatekeeperAssess: false,
    artifactName: `${name.replace(' ', '-')}-${version}-mac-\${arch}.\${ext}`,
    extendInfo: {
      NSCameraUsageDescription: 'For video calls with students.',
      NSMicrophoneUsageDescription: 'For video calls with students.',
      NSLocalNetworkUsageDescription: 'To find the office computer in this building.',
    },
  },
  win: {
    icon: join(root, 'app/icons/office.ico'),
    target: [
      { target: 'nsis', arch: ['x64'] },
      { target: 'zip', arch: ['x64'] },
    ],
    artifactName: `${name.replace(' ', '-')}-${version}-windows-x64.\${ext}`,
  },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    deleteAppDataOnUninstall: false,
    shortcutName: name,
  },
}
const { build: pack, Platform } = createRequire(join(tools, 'x.js'))('electron-builder')
await pack({
  projectDir: stage,
  config,
  targets: (has('--win') ? Platform.WINDOWS : Platform.current()).createTarget(),
  publish: 'never',
})
console.log(`${name} ${version}: ${join(out, training ? 'training' : 'office')}`)
