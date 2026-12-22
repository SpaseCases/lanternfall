// Reads code by function instead of by file, to keep a session's context small.
//   node tools/outline.ts <file.ts> [more.ts]        what's in it: line range, name, first line of its comment
//   node tools/outline.ts <file.ts> stepWalk,wayUp   only those, with line numbers (Class.method works too)
import { readFileSync } from 'node:fs';
import ts from 'typescript';

type Item = { name: string; from: number; to: number; head: string; note: string; depth: number };

function outline(file: string): { items: Item[]; lines: string[] } {
  const text = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const line = (pos: number) => src.getLineAndCharacterOfPosition(pos).line + 1;
  const items: Item[] = [];

  const add = (node: ts.Node, name: string, depth: number) => {
    const comments = ts.getLeadingCommentRanges(text, node.getFullStart()) ?? [];
    const start = node.getStart(src);
    // Only a comment that touches the declaration belongs to it.
    const own = comments.filter((c) => !/\n\s*\n/.test(text.slice(c.end, start)));
    const note = own.map((c) => text.slice(c.pos, c.end)).join(' ').replace(/^[/*\s]+|\*\/|\n\s*(\*|\/\/)?/g, ' ').trim();
    const head = (text.slice(start, start + 400).split('\n')[0] ?? '').replace(/\s*\{?\s*$/, '');
    items.push({ name, from: line(own[0]?.pos ?? start), to: line(node.getEnd()), head, note, depth });
  };

  const isFn = (n?: ts.Node) => !!n && (ts.isArrowFunction(n) || ts.isFunctionExpression(n));
  const visit = (node: ts.Node, depth: number, prefix: string) => {
    if (ts.isFunctionDeclaration(node) && node.name) {
      add(node, prefix + node.name.text, depth);
      if (node.body) for (const s of node.body.statements) inner(s, depth + 1, prefix);
    } else if (ts.isClassDeclaration(node) && node.name) {
      add(node, node.name.text, depth);
      for (const m of node.members) {
        if ((ts.isMethodDeclaration(m) || ts.isAccessor(m)) && m.name) add(m, `${node.name.text}.${m.name.getText(src)}`, depth + 1);
        else if (ts.isConstructorDeclaration(m)) add(m, `${node.name.text}.constructor`, depth + 1);
        else if (ts.isPropertyDeclaration(m) && isFn(m.initializer)) add(m, `${node.name.text}.${m.name.getText(src)}`, depth + 1);
      }
    } else if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) add(node, node.name.text, depth);
    else if (ts.isVariableStatement(node)) {
      const names = node.declarationList.declarations.map((d) => d.name.getText(src));
      add(node, names.join(','), depth);
    } else if (ts.isExpressionStatement(node) && ts.isCallExpression(node.expression)) {
      // test('title', ...) blocks: listed by title
      const [title] = node.expression.arguments;
      if (title && ts.isStringLiteralLike(title) && line(node.end) > line(node.getStart(src))) add(node, title.text, depth);
    }
  };
  // Functions inside a function (closures), only the ones long enough to be worth jumping to.
  const inner = (s: ts.Statement, depth: number, prefix: string) => {
    if (line(s.end) - line(s.getStart(src)) < 8) return;
    if (ts.isFunctionDeclaration(s)) visit(s, depth, prefix);
    else if (ts.isVariableStatement(s) && s.declarationList.declarations.some((d) => isFn(d.initializer))) visit(s, depth, prefix);
  };
  for (const s of src.statements) visit(s, 0, '');
  return { items, lines: text.split('\n') };
}

const args = process.argv.slice(2);
const files = args.filter((a) => /\.[cm]?[tj]s$/.test(a));
const wanted = args.filter((a) => !files.includes(a)).flatMap((a) => a.split(',')).filter(Boolean);
if (!files.length) {
  console.log('node tools/outline.ts <file.ts> [more.ts] [name,name]');
  process.exit(1);
}
const found = new Set<string>();
for (const file of files) {
  const { items, lines } = outline(file);
  if (!wanted.length) {
    console.log(`${file} (${lines.length} lines)`);
    for (const i of items) {
      const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
      console.log(`${'  '.repeat(i.depth)}${i.from}-${i.to} ${cut(i.head, 90)}${i.note ? ' // ' + cut(i.note, 80) : ''}`);
    }
    continue;
  }
  for (const w of wanted) {
    for (const i of items.filter((x) => x.name === w || x.name.split(/[.,]/).includes(w))) {
      found.add(w);
      console.log(`${file}:${i.from}-${i.to}`);
      for (let n = i.from; n <= i.to; n++) console.log(`${n}\t${lines[n - 1]}`);
    }
  }
}
const missing = wanted.filter((w) => !found.has(w));
if (missing.length) {
  console.log(`not found: ${missing.join(', ')}`);
  process.exitCode = 1;
}
