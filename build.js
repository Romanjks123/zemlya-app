/** build.js — збирає клієнтську частину (React) у public/app.js за допомогою esbuild. */
const watch = process.argv.includes('--watch');
const opts = {
  entryPoints: ['client/src/main.jsx'],
  bundle: true,
  jsx: 'automatic',
  outfile: 'public/app.js',
  minify: !watch,
  define: { 'process.env.NODE_ENV': JSON.stringify(watch ? 'development' : 'production') },
};
const esbuild = require('esbuild');
if (watch) esbuild.context(opts).then((ctx) => ctx.watch());
else esbuild.build(opts).then(() => console.log('Зібрано public/app.js'));
