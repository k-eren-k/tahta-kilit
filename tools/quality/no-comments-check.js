import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const SKIPPED_DIRECTORIES = new Set(['node_modules', '.git', 'docs', 'data', 'data-board', 'dist', 'target', 'gen', '.gradle', '.vercel-deploy']);
const SKIPPED_FILES = new Set(['Cargo.lock', 'package-lock.json']);
const GENERATED_FILES = new Set(['apps/api/api/index.js']);
const SCRIPT_EXTENSIONS = new Set(['.sh', '.service', '.conf', '.toml', '.yml', '.yaml', '.desktop']);
const REGEX_KEYWORDS = new Set(['return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new', 'else', 'do']);
const REGEX_PRECEDERS = new Set(['', '(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '<', '>', '~', '^']);

class CodeScanner {
  constructor(source, allowSlashSlashComments = true) {
    this.source = source;
    this.position = 0;
    this.line = 1;
    this.previous = '';
    this.found = [];
    this.allowLineComments = allowSlashSlashComments;
  }

  peek(offset = 0) {
    return this.source[this.position + offset];
  }

  advance() {
    if (this.peek() === '\n') this.line += 1;
    this.position += 1;
  }

  skipLineComment() {
    this.found.push(this.line);
    while (this.position < this.source.length && this.peek() !== '\n') this.advance();
  }

  skipBlockComment() {
    this.found.push(this.line);
    this.advance();
    this.advance();
    while (this.position < this.source.length && !(this.peek() === '*' && this.peek(1) === '/')) this.advance();
    this.advance();
    this.advance();
  }

  skipString(quote) {
    this.advance();
    while (this.position < this.source.length && this.peek() !== quote) {
      if (this.peek() === '\\') this.advance();
      this.advance();
    }
    this.advance();
  }

  skipTemplate() {
    this.advance();
    while (this.position < this.source.length && this.peek() !== '`') {
      if (this.peek() === '\\') {
        this.advance();
        this.advance();
      } else if (this.peek() === '$' && this.peek(1) === '{') {
        this.advance();
        this.advance();
        this.scanCode(true);
      } else {
        this.advance();
      }
    }
    this.advance();
  }

  skipRegex() {
    let inClass = false;
    this.advance();
    while (this.position < this.source.length) {
      const current = this.peek();
      if (current === '\\') this.advance();
      else if (current === '[') inClass = true;
      else if (current === ']') inClass = false;
      else if (current === '/' && !inClass) break;
      this.advance();
    }
    this.advance();
  }

  regexAllowed() {
    if (REGEX_PRECEDERS.has(this.previous)) return true;
    const before = this.source.slice(Math.max(0, this.position - 12), this.position);
    const word = /([A-Za-z]+)\s*$/.exec(before);
    return Boolean(word) && REGEX_KEYWORDS.has(word[1]);
  }

  scanCode(untilClosingBrace = false) {
    let depth = 0;
    while (this.position < this.source.length) {
      const current = this.peek();
      const following = this.peek(1);
      if (current === '/' && following === '/' && this.allowLineComments) this.skipLineComment();
      else if (current === '/' && following === '*') this.skipBlockComment();
      else if (current === '"' || current === "'") this.skipString(current);
      else if (current === '`') this.skipTemplate();
      else if (current === '/' && this.allowLineComments && this.regexAllowed()) this.skipRegex();
      else {
        if (current === '{') depth += 1;
        if (current === '}') {
          if (untilClosingBrace && depth === 0) return this.advance();
          depth -= 1;
        }
        if (!/\s/.test(current)) this.previous = current;
        this.advance();
        continue;
      }
      this.previous = 'x';
    }
  }
}

function hashCommentColumn(text) {
  let quote = null;
  for (let index = 0; index < text.length; index += 1) {
    const current = text[index];
    if (quote) {
      if (current === '\\' && quote === '"') index += 1;
      else if (current === quote) quote = null;
    } else if (current === '"' || current === "'") quote = current;
    else if (current === '#' && (index === 0 || /\s/.test(text[index - 1]))) return index;
  }
  return -1;
}

function scriptComments(source) {
  const found = [];
  source.split('\n').forEach((text, index) => {
    const isShebang = index === 0 && text.startsWith('#!');
    if (!isShebang && hashCommentColumn(text) !== -1) found.push(index + 1);
  });
  return found;
}

function rawStringEnd(source, start) {
  const opening = /^b?r(#*)"/.exec(source.slice(start, start + 40));
  if (!opening) return -1;
  const closing = `"${opening[1]}`;
  const end = source.indexOf(closing, start + opening[0].length);
  return end === -1 ? source.length : end + closing.length;
}

function skipRustString(source, start) {
  let index = start + 1;
  while (index < source.length && source[index] !== '"') index += source[index] === '\\' ? 2 : 1;
  return index + 1;
}

function skipRustChar(source, start) {
  if (source[start + 1] === '\\') return source.indexOf("'", start + 2) + 1;
  if (source[start + 2] === "'") return start + 3;
  return start + 1;
}

function skipRustBlockComment(source, start) {
  let depth = 1;
  let index = start + 2;
  while (index < source.length && depth > 0) {
    if (source.startsWith('/*', index)) {
      depth += 1;
      index += 2;
    } else if (source.startsWith('*/', index)) {
      depth -= 1;
      index += 2;
    } else index += 1;
  }
  return index;
}

function rustComments(source) {
  const found = [];
  const lineAt = (position) => source.slice(0, position).split('\n').length;
  let index = 0;
  while (index < source.length) {
    const current = source[index];
    const raw = /[rb]/.test(current) && !/[A-Za-z0-9_]/.test(source[index - 1] || '') ? rawStringEnd(source, index) : -1;
    if (raw !== -1) index = raw;
    else if (source.startsWith('//', index)) {
      found.push(lineAt(index));
      while (index < source.length && source[index] !== '\n') index += 1;
    } else if (source.startsWith('/*', index)) {
      found.push(lineAt(index));
      index = skipRustBlockComment(source, index);
    } else if (current === '"') index = skipRustString(source, index);
    else if (current === "'") index = skipRustChar(source, index);
    else index += 1;
  }
  return found;
}

function htmlComments(source) {
  const found = [];
  let index = source.indexOf('<!--');
  while (index !== -1) {
    found.push(source.slice(0, index).split('\n').length);
    index = source.indexOf('<!--', index + 1);
  }
  return found;
}

function jsonComments(source) {
  try {
    JSON.parse(source);
    return [];
  } catch {
    return [1];
  }
}

export function findComments(fileName, source) {
  const extension = extname(fileName);
  if (extension === '.js') {
    const scanner = new CodeScanner(source);
    scanner.scanCode();
    return scanner.found;
  }
  if (extension === '.css') {
    const scanner = new CodeScanner(source, false);
    scanner.scanCode();
    return scanner.found;
  }
  if (extension === '.rs') return rustComments(source);
  if (extension === '.html') return htmlComments(source);
  if (extension === '.json') return jsonComments(source);
  if (SCRIPT_EXTENSIONS.has(extension)) return scriptComments(source);
  return [];
}

function walk(directory, visit) {
  for (const name of readdirSync(directory)) {
    if (SKIPPED_DIRECTORIES.has(name)) continue;
    const full = join(directory, name);
    if (statSync(full).isDirectory()) walk(full, visit);
    else if (!SKIPPED_FILES.has(name)) visit(full);
  }
}

export function scanProject(root) {
  const violations = [];
  walk(root, (file) => {
    if (GENERATED_FILES.has(relative(root, file).split(sep).join('/'))) return;
    for (const line of findComments(file, readFileSync(file, 'utf8'))) {
      violations.push(`${relative(root, file)}:${line}`);
    }
  });
  return violations;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const violations = scanProject(process.cwd());
  if (violations.length > 0) {
    console.error(`Yorum satırı bulundu:\n${violations.join('\n')}`);
    process.exit(1);
  }
  console.log('Yorum denetimi temiz.');
}
