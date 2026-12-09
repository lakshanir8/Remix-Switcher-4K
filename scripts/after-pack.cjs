// Puts the Remix icon into the packed Windows exe. electron-builder skips this when signAndEditExecutable is false,
// so the installed app and its shortcuts showed the default Electron icon.
const path = require('node:path');
exports.default = async function (ctx) {
  if (ctx.electronPlatformName !== 'win32') return;
  const { rcedit } = await import('rcedit');
  const exe = path.join(ctx.appOutDir, ctx.packager.appInfo.productFilename + '.exe');
  await rcedit(exe, { icon: path.join(ctx.packager.projectDir, 'build', 'icon.ico') });
  console.log('rcedit: icon set on', exe);
};
