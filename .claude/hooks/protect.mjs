// ユーザーだけが変える文書を、Claudeが書き換えようとしたら止める(終了コード2で止まる)。
let input = '';
process.stdin.on('data', d => (input += d));
process.stdin.on('end', () => {
  let file = '';
  try { file = (JSON.parse(input).tool_input || {}).file_path || ''; } catch { process.exit(0); }
  const f = file.replace(/\\/g, '/');
  if (/(^|\/)docs\/vision\.md$/.test(f)) {
    console.error('docs/vision.md はユーザーだけが変える文書です。変えたい内容は、提案としてユーザーに伝えてください。');
    process.exit(2);
  }
  process.exit(0);
});
