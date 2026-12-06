import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolve } from 'node:path';
import { findComments, scanProject } from '../../../tools/quality/no-comments-check.js';

const PROJECT_ROOT = resolve(import.meta.dirname, '..', '..', '..');

describe('yorum denetimi', () => {
  it('projede hiç yorum satırı yoktur', () => {
    assert.deepEqual(scanProject(PROJECT_ROOT), []);
  });

  const cases = [
    ['a.js', 'const a = 1;\n// not', [2]],
    ['a.js', '/* blok */ const a = 1;', [1]],
    ['a.js', 'const a = 1; /* x\ny */', [1]],
    ['a.css', 'a { color: red; } /* x */', [1]],
    ['a.html', '<p>x</p>\n<!-- y -->', [2]],
    ['a.sh', '#!/bin/sh\necho hi\n# yorum', [3]],
    ['a.service', '[Unit]\n# yorum', [2]],
    ['a.json', '{ "a": 1, }', [1]],
    ['a.rs', 'fn a() {}\n// yorum', [2]],
    ['a.rs', 'let x = 1; /* a /* b */ c */', [1]],
    ['a.rs', '/// belge\nfn a() {}', [1]],
    ['a.toml', 'name = "a"\n[x] # yorum', [2]],
    ['a.yml', 'run: echo hi # yorum', [1]],
  ];
  for (const [file, source, expected] of cases) {
    it(`${file}: yorumu yakalar`, () => assert.deepEqual(findComments(file, source), expected));
  }

  const clean = [
    ['a.js', 'const url = "http://x.com"; const t = `//${1}`; const r = /a\\/\\/b/; const q = a / b / c;'],
    ['a.js', "const s = '/* not */';"],
    ['a.css', 'a::after { content: "//"; }'],
    ['a.sh', '#!/bin/sh\necho "# not"'],
    ['a.json', '{"a": "//x"}'],
    ['a.rs', "let a = \"// not\"; let c = 'x'; let l: &'static str = r#\"/* no */\"#; fn f<'a>(x: &'a str) {}"],
    ['a.rs', "let q = '\\''; let u = '/'; let url = \"http://x\";"],
    ['a.toml', 'name = "a # b"\nurl = "x#y"'],
    ['a.yml', 'run: echo "${#list}" && echo a#b'],
  ];
  for (const [file, source] of clean) {
    it(`${file}: dizge ve regex içindeki işaretler yorum sayılmaz`, () => assert.deepEqual(findComments(file, source), []));
  }
});
