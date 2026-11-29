// Verifies the TypeScript classifiers (src/lib/classifier) give the same
// probabilities as the original scikit-learn models.
//   python BACKEND/classifier/export_js_models.py   (writes the fixture)
//   node scripts/check-classifier-parity.mjs
import fs from 'node:fs';
import path from 'node:path';
import Module, { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const ts = require('typescript');

// Compile src/lib/classifier/index.ts to CommonJS in memory and load it from
// its own folder so the relative JSON imports resolve.
const srcPath = path.join(root, 'src', 'lib', 'classifier', 'index.ts');
const { outputText } = ts.transpileModule(fs.readFileSync(srcPath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true, resolveJsonModule: true },
});
const mod = new Module(srcPath);
mod.filename = srcPath;
mod.paths = Module._nodeModulePaths(path.dirname(srcPath));
mod._compile(outputText, srcPath);
const clf = mod.exports;

const fixture = JSON.parse(fs.readFileSync(path.join(root, 'scripts', 'classifier-parity-fixture.json'), 'utf8'));
const checks = [
  ['intent', clf.intentProbabilities],
  ['finance', clf.financeProbabilities],
  ['civic-risk', clf.civicRiskProbabilities],
];

let worst = 0;
let labelMismatches = 0;
for (const [name, fn] of checks) {
  let maxDiff = 0;
  fixture.samples.forEach((text, i) => {
    const js = fn(text);
    const py = fixture[name][i];
    js.forEach((p, k) => { maxDiff = Math.max(maxDiff, Math.abs(p - py[k])); });
    const argmax = (a) => a.indexOf(Math.max(...a));
    if (argmax(js) !== argmax(py)) {
      labelMismatches++;
      console.log(`  ${name}: label differs for "${text}"`);
    }
  });
  worst = Math.max(worst, maxDiff);
  console.log(`${name.padEnd(10)} max probability difference vs scikit-learn: ${maxDiff.toExponential(2)}`);
}
const ok = worst < 1e-4 && labelMismatches === 0;
console.log(ok ? 'PARITY OK' : 'PARITY FAILED');
process.exitCode = ok ? 0 : 1;
