// Builds docs-site/*.html and docs/shortcuts/SHORTCUTS.md from the one shortcut list in
// src/renderer/shortcuts/registry.ts. Run: npm run docs:keys
import { writeFileSync, mkdirSync } from 'node:fs';
(globalThis as any).localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
(globalThis as any).window = globalThis; (globalThis as any).addEventListener = () => {};
const { ACTIONS } = await import('../src/renderer/shortcuts/registry.ts');
const pretty = (k: string) => k.replace('Shift+/', '?').replace(/\+/g, ' + ');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const groups = [...new Set(ACTIONS.map((a: any) => a.group))] as string[];
const NAV: [string, string][] = [['index.html', 'About'], ['getting-started.html', 'Getting started'], ['shortcuts.html', 'Shortcut reference'], ['api.html', 'Shortcut API'], ['how-to.html', 'How to'], ['how-to-fix.html', 'How to fix'], ['folders.html', 'Folder guide']];
const CSS = `:root{--bg:#10151c;--panel:#161c25;--line:#27303c;--tx:#d7e0ea;--mut:#8da0b5;--acc:#8fb4d8;--code:#0b0f14}
@media(prefers-color-scheme:light){:root{--bg:#f7f9fb;--panel:#fff;--line:#dbe2ea;--tx:#1b2430;--mut:#5b6b7d;--acc:#2b6cb0;--code:#eef2f6}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font:16px/1.65 Inter,Segoe UI,system-ui,sans-serif}
header{position:sticky;top:0;background:var(--panel);border-bottom:1px solid var(--line);padding:12px 24px;display:flex;gap:16px;align-items:center;z-index:2}
header b{font-size:17px}header span{color:var(--mut);font-size:13px}
.wrap{display:grid;grid-template-columns:230px minmax(0,1fr) 200px;gap:32px;max-width:1280px;margin:0 auto;padding:24px}
nav.side a{display:block;padding:6px 12px;border-radius:6px;color:var(--mut);text-decoration:none;font-size:14px}
nav.side a.on{background:var(--panel);color:var(--tx);border:1px solid var(--line)}nav.side a:hover{color:var(--tx)}
h1{font-size:32px;line-height:1.2;margin:.2em 0 .5em}h2{margin-top:2em;padding-top:.4em;border-top:1px solid var(--line)}h3{margin-top:1.4em}
.lead{font-size:19px;color:var(--mut)}table{border-collapse:collapse;width:100%;font-size:14px;margin:12px 0}th,td{border-bottom:1px solid var(--line);padding:7px 8px;text-align:left}
th{color:var(--mut);font-weight:600}kbd{font:600 12px ui-monospace,Consolas,monospace;background:var(--panel);border:1px solid var(--line);border-bottom-width:2px;border-radius:5px;padding:1px 6px;white-space:nowrap}
code,pre{background:var(--code);border-radius:6px;font:13px ui-monospace,Consolas,monospace}code{padding:1px 5px}pre{padding:12px 14px;overflow:auto}
.box{border:1px solid var(--line);border-left:3px solid var(--acc);background:var(--panel);padding:10px 14px;border-radius:6px;margin:14px 0}.box b{color:var(--acc)}
aside.toc{position:sticky;top:70px;align-self:start;font-size:13px}aside.toc a{display:block;color:var(--mut);text-decoration:none;padding:3px 0}aside.toc div{color:var(--tx);font-weight:600;margin-bottom:6px}
input#q{width:100%;padding:8px 10px;border:1px solid var(--line);background:var(--panel);color:var(--tx);border-radius:6px;margin:6px 0 10px}
@media(max-width:900px){.wrap{grid-template-columns:1fr}aside.toc{display:none}}`;
const page = (file: string, title: string, body: string) => {
  const heads = [...body.matchAll(/<h2 id="([^"]+)">([^<]+)<\/h2>/g)].map(m => `<a href="#${m[1]}">${m[2]}</a>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | Remix Switcher docs</title><style>${CSS}</style></head><body>
<header><b>Remix Switcher</b><span>Docs</span></header><div class="wrap"><nav class="side">${NAV.map(([f, t]) => `<a href="${f}"${f === file ? ' class="on"' : ''}>${t}</a>`).join('')}</nav>
<main><h1>${title}</h1>${body}</main><aside class="toc"><div>On this page</div>${heads}</aside></div></body></html>`;
};
const rows = (g: string) => ACTIONS.filter((a: any) => a.group === g).map((a: any) => `<tr><td>${esc(a.label)}${a.confirm ? ' <em>(press twice)</em>' : ''}</td><td><kbd>${esc(pretty(a.key))}</kbd></td><td><code>${a.id}</code></td><td>${a.wired === 'obs' ? 'Sends a request to OBS' : 'This window only'}</td><td>${esc(a.note || '')}</td></tr>`).join('');
const pages: Record<string, [string, string]> = {};
pages['index.html'] = ['About', `<p class="lead">Because a live show has no time to look for a button.</p>
<p>Remix Switcher is a free, open-source switcher that drives OBS Studio. The keyboard layer lets you run a whole show without the mouse: switch cameras, cut, fade, pop graphics, record and go live.</p>
<h2 id="use-cases">Use cases</h2>
<h3>Events and church services</h3><div class="box"><b>Scenario:</b> One operator runs three cameras and a lower third. Keys <kbd>1</kbd> to <kbd>4</kbd> pick the next shot, <kbd>Enter</kbd> cuts, <kbd>L</kbd> shows the name strip.</div>
<h3>Streamers and small broadcasts</h3><div class="box"><b>Scenario:</b> Hands stay on the keyboard while the mouse moves the game. <kbd>Shift</kbd> + number puts a source straight to program.</div>
<h3>Classes and webinars</h3><div class="box"><b>Scenario:</b> A teacher flips between the slides and the camera with the number keys, and records with <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>R</kbd>.</div>
<h2 id="how-it-works">How it works</h2>
<p>All shortcuts live in one list in the code (<code>src/renderer/shortcuts/registry.ts</code>). The app, the on-screen help (<kbd>F1</kbd>) and these pages are all built from that list, so they cannot disagree.</p>
<h2 id="status">Status</h2><p>Tested on Linux with a mock OBS. Not tested on Windows or macOS, and not tested with real cameras. See <a href="how-to-fix.html">How to fix</a> if a key does nothing.</p>`];
pages['getting-started.html'] = ['Getting started', `<h2 id="open-help">1. Open the shortcut list</h2><p>Press <kbd>F1</kbd> or <kbd>?</kbd> (<kbd>Shift</kbd> + <kbd>/</kbd>) anywhere in the app. Press <kbd>Esc</kbd> to close.</p>
<h2 id="first-switch">2. Make your first switch</h2><ol><li>Press <kbd>2</kbd>. Input 2 goes to preview.</li><li>Press <kbd>Enter</kbd> for a cut, or <kbd>Space</kbd> for a timed transition.</li><li>A short label at the top of the window confirms what the key did, for example <code>CUT</code>.</li></ol>
<h2 id="ready">3. Check that OBS is connected</h2><p>The help window shows <b>OBS connected</b> or <b>OBS offline</b>. When OBS is offline the keys are ignored and the label says <code>OBS OFFLINE: key ignored</code>. Nothing is queued.</p>
<h2 id="safe">Safety rules</h2><ul><li>Keys are ignored while you type in a text box.</li><li>Going live needs the stream key pressed twice within 3 seconds.</li><li><kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>K</kbd> turns every shortcut off and on again.</li></ul>`];
pages['shortcuts.html'] = ['Shortcut reference', `<p>Built from the code. ${ACTIONS.length} actions. <kbd>Ctrl</kbd> means Ctrl on Windows and Linux. On macOS it also accepts Cmd (not tested). Keys use the physical key position, so they work the same on other keyboard layouts (tested only with a US layout).</p>
<input id="q" placeholder="Search shortcuts" oninput="for(const r of document.querySelectorAll('tbody tr'))r.hidden=!r.textContent.toLowerCase().includes(this.value.toLowerCase())">
${groups.map(g => `<h2 id="${g.toLowerCase().replace(/[^a-z]+/g, '-')}">${g}</h2><table><thead><tr><th>Action</th><th>Key</th><th>Id</th><th>Does</th><th>Note</th></tr></thead><tbody>${rows(g)}</tbody></table>`).join('')}`];
pages['api.html'] = ['Shortcut API', `<p class="lead">Read, run and change shortcuts from code.</p><p>The API lives on <code>window.remixShortcuts</code> inside the app window (open developer tools to use it). It exists only after the app is open past the launcher.</p>
<h2 id="methods">Methods</h2><table><thead><tr><th>Call</th><th>Returns</th><th>What it does</th></tr></thead><tbody>
<tr><td><code>list()</code></td><td>array</td><td>Every action: <code>id</code>, <code>group</code>, <code>label</code>, <code>key</code> (current), <code>default</code></td></tr>
<tr><td><code>run(id)</code></td><td>true or false</td><td>Runs the action as if its key was pressed. False if the id is unknown. Skips the double-press check.</td></tr>
<tr><td><code>bind(id, key)</code></td><td>{ ok, why? }</td><td>Changes a key. Refuses when another action already uses it.</td></tr>
<tr><td><code>reset(id?)</code></td><td>nothing</td><td>One action back to default, or all when no id is given</td></tr>
<tr><td><code>enable(true or false)</code></td><td>nothing</td><td>Turns all shortcuts on or off (same as Ctrl + Alt + K)</td></tr>
<tr><td><code>enabled()</code></td><td>true or false</td><td>Current on/off state</td></tr></tbody></table>
<h2 id="key-names">Key names</h2><p>Modifiers come first in this order: <code>Ctrl</code>, <code>Alt</code>, <code>Shift</code>, then the key: <code>A</code> to <code>Z</code>, <code>0</code> to <code>9</code>, <code>F1</code> to <code>F12</code>, <code>Enter</code>, <code>Space</code>, <code>[</code>, <code>]</code>, <code>/</code> and so on. Examples: <code>Ctrl+Alt+R</code>, <code>Shift+3</code>.</p>
<h2 id="examples">Examples</h2><pre>remixShortcuts.list().filter(a =&gt; a.group === 'Switching')
remixShortcuts.run('cut')
remixShortcuts.bind('gfx1', 'Alt+G')   // { ok: true }
remixShortcuts.bind('gfx2', 'Alt+G')   // { ok: false, why: 'already used by ...' }
remixShortcuts.reset()                 // all back to default</pre>
<h2 id="storage">Where changes are stored</h2><p>In the app window's local storage under <code>remix-keys</code> (changed keys) and <code>remix-keys-on</code> (on or off). OBS is never changed by a key change.</p>
<h2 id="obs-side">What the actions send to OBS</h2><p>Remix uses obs-websocket v5: preview and program use <code>SetCurrentPreviewScene</code> and <code>SetCurrentProgramScene</code>, AUTO uses <code>TriggerStudioModeTransition</code>, record and stream use <code>StartRecord</code>, <code>StopRecord</code>, <code>StartStream</code> and <code>StopStream</code>. See <code>docs/OBS-MAPPING.md</code> in the repo.</p>`];
pages['how-to.html'] = ['How to', `<h2 id="switch">Switch a camera live</h2><ol><li>Press the number of the next source (<kbd>1</kbd> to <kbd>6</kbd>).</li><li>Press <kbd>Enter</kbd> to cut or <kbd>Space</kbd> for the timed transition.</li></ol><p>To skip the preview step, press <kbd>Shift</kbd> + the number. The source goes straight to program.</p>
<h2 id="transition">Change the transition and its speed</h2><p><kbd>Alt</kbd> + <kbd>1</kbd> to <kbd>7</kbd> pick the transition. <kbd>[</kbd> makes it faster and <kbd>]</kbd> slower, in steps from 250 ms to 2500 ms.</p>
<h2 id="graphics">Show and hide graphics</h2><p><kbd>G</kbd> toggles GFX1 (logo). <kbd>L</kbd> toggles GFX2 (lower third).</p>
<h2 id="record">Record and go live</h2><ol><li><kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>R</kbd> starts and stops recording. <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>P</kbd> pauses.</li><li>To go live press <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>S</kbd> once to arm it, then again within 3 seconds. The same two presses stop the stream.</li></ol>
<h2 id="change-key">Change a key</h2><ol><li>Press <kbd>F1</kbd>.</li><li>Click the key chip next to the action.</li><li>Press the new key. If it is taken you get a message and nothing changes. <kbd>Esc</kbd> cancels.</li><li>The <em>undo</em> link next to a changed key puts the default back. <em>Reset all</em> restores everything.</li></ol>
<h2 id="off">Turn shortcuts off for a while</h2><p>Press <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>K</kbd>, or use <em>Turn off</em> in the help window.</p>
<h2 id="not-included">Not included yet</h2><p>No keys for audio mute or fader, for media transport (play, pause) or for the bus rows C and D, because those are not wired to OBS in this build.</p>`];
pages['how-to-fix.html'] = ['How to fix', `<p class="lead">Find the symptom, try the fix in order.</p>
<h2 id="nothing">A key does nothing and no label shows</h2><ol><li>Open the list with <kbd>F1</kbd>. If it shows <b>OFF</b>, press <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>K</kbd> or click <em>Turn on</em>.</li><li>Click on an empty part of the window. Keys are ignored while a text box has the cursor.</li><li>Close the shortcut list. While it is open, only its own keys work.</li><li>Still nothing? The key may have been changed. Open <kbd>F1</kbd> and read the key next to the action.</li></ol>
<h2 id="offline">The label says OBS OFFLINE: key ignored</h2><p>The app is not connected to OBS. Look at the Pre-Flight button in the top bar, or restart the app (it starts OBS itself). Keys pressed while offline are dropped on purpose, so a late key never fires by surprise.</p>
<h2 id="stream">Go live only shows "press again to confirm"</h2><p>That is the safety step. Press the same keys again within 3 seconds. After 3 seconds you must start over.</p>
<h2 id="taken">I cannot save a new key: already used</h2><p>The message names the action that has it. Give that action another key first, or choose a different key.</p>
<h2 id="browser">A key opens something in the system instead (print, find, reload)</h2><p>Remix shortcuts use plain keys and Ctrl + Alt combinations to stay clear of these. If your own change clashes with a system key, press <em>Reset all</em> in the list.</p>
<h2 id="reset">Start from clean</h2><p>Click <em>Reset all</em> in the help window. For a full wipe from developer tools run <code>localStorage.removeItem('remix-keys'); localStorage.removeItem('remix-keys-on')</code> and restart.</p>
<h2 id="mac">Ctrl keys on macOS</h2><p>Cmd is accepted where a shortcut says Ctrl. This was not tested on a Mac, so report anything odd.</p>
<h2 id="wrong">The wrong source goes to program</h2><p>Number keys follow the order in the reference table: 1 to 4 are Input 1 to 4, 5 is Media Clip, 6 is Media Sequencer. In V2 the bus names MS 1 and MS 2 map to Input 3 and Input 4, so the bus label and the key number can differ.</p>
<h2 id="report">Still stuck</h2><p>Open an issue in the repo with: the key, what you expected, what the label showed, and the output of <code>remixShortcuts.list()</code>.</p>`];
pages['folders.html'] = ['Folder guide', `<p class="lead">Where everything lives, and where new things go, so nothing gets lost.</p>
<div class="box"><b>Rule:</b> existing folders are not renamed, moved or emptied. New work goes in new folders next to them. The shortcut work added <code>src/renderer/shortcuts/</code>, <code>docs-site/</code> and <code>docs/shortcuts/</code> and edited two existing files by a few lines each (<code>App.tsx</code>, <code>Studio.tsx</code>).</div>
<h2 id="map">Map</h2><table><thead><tr><th>Folder</th><th>What is in it</th><th>Add new things here when</th></tr></thead><tbody>
<tr><td><code>src/main/</code></td><td>Electron main process: window, OBS start and checks</td><td>It needs the operating system</td></tr>
<tr><td><code>src/renderer/</code></td><td>The app screen (React): <code>store.ts</code>, <code>App.tsx</code></td><td>It is something you see or click</td></tr>
<tr><td><code>src/renderer/components/</code></td><td>Screens: V1 <code>Studio.tsx</code>, V2 and V3 <code>V2.tsx</code>, monitors, launcher</td><td>A new panel or screen</td></tr>
<tr><td><code>src/renderer/shortcuts/</code></td><td>Keyboard list (<code>registry.ts</code>) and key handler with help window</td><td>A new shortcut: add one line to the list only</td></tr>
<tr><td><code>src/renderer/obs/</code></td><td>obs-websocket client and OBS setup</td><td>A new OBS request</td></tr>
<tr><td><code>mock/</code></td><td>Fake OBS for tests</td><td>A test needs a new fake answer</td></tr>
<tr><td><code>tests/</code></td><td>Automatic tests (<code>tests/real/</code> needs a real OBS)</td><td>A new rule must stay true</td></tr>
<tr><td><code>scripts/</code></td><td>Build helpers: OBS download, docs generator, folder check</td><td>A new build step</td></tr>
<tr><td><code>docs/</code></td><td>Notes for developers: <code>OBS-MAPPING.md</code>, <code>shortcuts/</code></td><td>A developer note</td></tr>
<tr><td><code>docs-site/</code></td><td>These web pages (generated, do not edit by hand)</td><td>Never edit. Change the generator, then rebuild</td></tr>
<tr><td><code>assets/</code></td><td>Our logos</td><td>A new logo or art file</td></tr>
<tr><td><code>build/</code>, <code>dist/</code>, <code>out/</code></td><td>Made by the build. Not in git</td><td>Never</td></tr>
<tr><td><code>legacy/</code></td><td>Old scripts, kept for reference</td><td>Never</td></tr></tbody></table>
<h2 id="checklist">Checklist for a new shortcut</h2><ol><li>Add one entry in <code>src/renderer/shortcuts/registry.ts</code>.</li><li>Run <code>npm run docs:keys</code>. The reference, API and markdown pages update.</li><li>Run <code>npm test</code>. It fails on a duplicate key, a bad key name, or a docs page that does not list every action.</li><li>Run <code>npm run check:structure</code>. It fails when a required file is missing or the markdown and web pages list different numbers of actions.</li></ol>
<h2 id="not-missed">How we avoid missing anything</h2><ul><li>One list drives the app, the help window and every docs page.</li><li><code>check:structure</code> checks that every required file exists and that the markdown and web pages agree. The tests check that each action id is in both.</li><li>Tests run the key logic (names, conflicts, rebinding).</li></ul>`];
mkdirSync('docs-site', { recursive: true }); mkdirSync('docs/shortcuts', { recursive: true });
for (const [f, [t, b]] of Object.entries(pages)) writeFileSync('docs-site/' + f, page(f, t, b));
const md = `# Remix keyboard shortcuts\n\nGenerated from src/renderer/shortcuts/registry.ts. Do not edit by hand. Run \`npm run docs:keys\`.\n\n` + groups.map(g => `## ${g}\n\n| Action | Key | Id | Does |\n|---|---|---|---|\n` + ACTIONS.filter((a: any) => a.group === g).map((a: any) => `| ${a.label}${a.confirm ? ' (press twice)' : ''} | ${pretty(a.key)} | ${a.id} | ${a.wired === 'obs' ? 'OBS request' : 'window only'} |`).join('\n')).join('\n\n') + '\n';
writeFileSync('docs/shortcuts/SHORTCUTS.md', md);
console.log('wrote', Object.keys(pages).length, 'pages,', ACTIONS.length, 'actions');
