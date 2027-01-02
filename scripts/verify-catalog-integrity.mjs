import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = process.cwd();
const catalogSrc = fs.readFileSync(path.join(root, 'catalog.js'), 'utf8');
const techSrc = fs.readFileSync(path.join(root, 'tech-info.js'), 'utf8');

const ctx = { window: {}, document: { getElementById: () => null } };
vm.runInNewContext(catalogSrc + '\n;this.__LABS = LABS;', ctx);
const labs = ctx.__LABS || [];
const missingFiles = [];
const missingRefs = [];

for (const lab of labs) {
  const cleanHref = String(lab.href || '').split('?')[0].split('#')[0];
  if (!fs.existsSync(path.join(root, cleanHref))) {
    missingFiles.push(`${lab.id} -> ${lab.href}`);
  }
  const refRegex = new RegExp(`\\b${lab.id}\\s*:\\s*\\{`);
  const refSection = techSrc.slice(techSrc.indexOf('const RESEARCH_REFS'));
  if (!refRegex.test(refSection)) {
    missingRefs.push(lab.id);
  }
}

if (missingFiles.length || missingRefs.length) {
  if (missingFiles.length) console.error('Missing HTML targets:\n' + missingFiles.join('\n'));
  if (missingRefs.length) console.error('Missing RESEARCH_REFS:\n' + missingRefs.join('\n'));
  process.exit(1);
}

console.log(`Catalog integrity OK: ${labs.length} labs verified (files + RESEARCH_REFS).`);
