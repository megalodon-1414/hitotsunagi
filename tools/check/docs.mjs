// 文書の決まり(docs/README.md)が守られているかを確かめる。
// 1. 一覧を持つフォルダでは、すべての文書が README.md の一覧に載っている。
// 2. 文書の頭に「状態:」がある。
import { readdirSync, readFileSync, existsSync } from 'node:fs';

const LISTED = ['docs/spec', 'docs/decisions', 'docs/research', 'docs/playtests', 'docs/archive'];
const HEADED = ['docs', 'docs/spec', 'docs/decisions', 'docs/research'];
const problems = [];

for (const dir of LISTED) {
  if (!existsSync(`${dir}/README.md`)) { problems.push(`${dir}/README.md がありません`); continue; }
  const readme = readFileSync(`${dir}/README.md`, 'utf8');
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.md') || f === 'README.md') continue;
    if (!readme.includes(f)) problems.push(`${dir}/README.md の一覧に ${f} がありません`);
  }
}
for (const dir of HEADED) {
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.md') || f === 'README.md') continue;
    const head = readFileSync(`${dir}/${f}`, 'utf8').split('\n').slice(0, 3).join('\n');
    if (!head.includes('状態:')) problems.push(`${dir}/${f} の頭に「状態:」がありません`);
  }
}

if (problems.length) {
  console.log('文書の決まりに合わない所があります。');
  problems.forEach(p => console.log('  ' + p));
  process.exit(1);
}
console.log('OK  文書の決まり(一覧と「状態」)');
