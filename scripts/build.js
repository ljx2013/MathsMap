import fs from 'fs-extra';
import { glob } from 'glob';
import matter from 'gray-matter';
import { marked } from 'marked';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PROBLEMS_DIR = path.join(ROOT, 'content', 'problems');
const SRC_DIR = path.join(ROOT, 'src');
const ASSETS_DIR = path.join(ROOT, 'assets');
const DIST_DIR = path.join(ROOT, 'dist');
const TEMPLATE_PATH = path.join(SRC_DIR, 'problem.html');

const BASE = (process.env.BASE_PATH ?? '/MathsMap').replace(/\/+$/, '');
const BASE_URL_PREFIXES = ['/assets/', '/app.js', '/search-index.json', '/problem/'];

const TYPE_LABELS = {
  single: '单选题',
  multiple: '多选题',
  blank: '填空题',
  solution: '解答题',
  proof: '证明题',
  truefalse: '判断题'
};

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toStringArray(value) {
  if (Array.isArray(value)) return value.map((item) => String(item));
  if (value == null || value === '') return [];
  return [String(value)];
}

function mapUrl(url) {
  if (!url.startsWith('/') || url.startsWith('//')) return url;
  const cut = url.search(/[?#]/);
  const pathname = cut === -1 ? url : url.slice(0, cut);
  const suffix = cut === -1 ? '' : url.slice(cut);
  const isKnown =
    pathname === '/' ||
    BASE_URL_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix));
  if (!isKnown) return url;
  return `${BASE}${pathname}${suffix}`;
}

/**
 * 为 GitHub Pages 项目站注入子路径：
 * 1) 在 <html> 上写入 data-base，供 dist/app.js 读取；
 * 2) 只改写已知根路径的 href/src，跳过 https://、//、# 等。
 */
function withBase(html) {
  let out = String(html).replace(/<html\b([^>]*)>/i, (match, attrs) => {
    if (/\bdata-base\s*=/.test(attrs)) return match;
    return `<html${attrs} data-base="${escapeHtml(BASE)}">`;
  });

  out = out.replace(
    /(href|src)\s*=\s*(["'])([^"']*)\2/gi,
    (_, attr, quote, url) => `${attr}=${quote}${mapUrl(url)}${quote}`
  );

  return out;
}

/**
 * 先遮罩代码块与行内代码，再把 $$...$$ 与 $...$ 替换为 @@MATHn@@ 占位符，
 * 避免 marked 改写 LaTeX；解析完成后还原为原始公式文本（仅做 HTML 字符转义）。
 */
function protectMath(markdown) {
  const codeChunks = [];
  const mathChunks = [];

  let text = String(markdown).replace(
    /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`)/g,
    (match) => {
      const token = `@@CODE${codeChunks.length}@@`;
      codeChunks.push(match);
      return token;
    }
  );

  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (match) => {
    const token = `@@MATH${mathChunks.length}@@`;
    mathChunks.push(match);
    return token;
  });

  text = text.replace(/(?<!\\)\$([^$\n]+?)(?<!\\)\$/g, (match) => {
    const token = `@@MATH${mathChunks.length}@@`;
    mathChunks.push(match);
    return token;
  });

  text = text.replace(/@@CODE(\d+)@@/g, (_, index) => codeChunks[Number(index)]);

  return { text, mathChunks };
}

function renderMarkdown(markdown) {
  const { text, mathChunks } = protectMath(markdown);
  const html = marked.parse(text, { gfm: true, breaks: false, async: false });
  return html.replace(/@@MATH(\d+)@@/g, (_, index) => escapeHtml(mathChunks[Number(index)]));
}

function splitSections(body) {
  const sections = { prompt: '', answer: '', solution: '' };
  const headingRe = /^##\s*(题面|答案|题解)\s*$/gm;
  const matches = [...String(body).matchAll(headingRe)];

  if (matches.length === 0) {
    sections.prompt = String(body).trim();
    return sections;
  }

  const leading = String(body).slice(0, matches[0].index).trim();
  if (leading) sections.prompt = leading;

  for (let i = 0; i < matches.length; i++) {
    const raw = matches[i][1];
    const key = raw === '题面' ? 'prompt' : raw === '答案' ? 'answer' : 'solution';
    const start = matches[i].index + matches[i][0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index : String(body).length;
    sections[key] = String(body).slice(start, end).trim();
  }

  return sections;
}

function makeExcerpt(markdown, maxLength = 120) {
  const text = String(markdown || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\$\$([\s\S]*?)\$\$/g, ' $1 ')
    .replace(/\$([^$\n]*)\$/g, ' $1 ')
    .replace(/\\(?:left|right|quad|qquad|,|;|!)/g, ' ')
    .replace(/\\\\/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s*([-*+]|\d+\.)\s+/gm, '')
    .replace(/(\*\*|__|\*|_|~~)/g, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (text.length > maxLength) {
    return text.slice(0, maxLength).trimEnd() + '…';
  }
  return text;
}

function renderTags(items, modifier) {
  return toStringArray(items)
    .map((item) => `<span class="tag tag--${modifier}">${escapeHtml(item)}</span>`)
    .join('');
}

function applyTemplate(template, values) {
  let html = template;
  for (const [key, value] of Object.entries(values)) {
    html = html.split(`{{${key}}}`).join(String(value));
  }
  return html;
}

async function loadProblems() {
  const files = await glob('*.md', { cwd: PROBLEMS_DIR });
  const problems = [];

  for (const file of files.sort()) {
    const fullPath = path.join(PROBLEMS_DIR, file);
    const raw = await fs.readFile(fullPath, 'utf8');
    const { data, content } = matter(raw);
    const sections = splitSections(content);

    problems.push({
      id: String(data.id == null ? '' : data.id),
      title: String(data.title == null ? '' : data.title),
      type: String(data.type == null ? '' : data.type),
      knowledge: toStringArray(data.knowledge),
      difficulty: data.difficulty,
      source: String(data.source == null ? '' : data.source),
      year: String(data.year == null ? '' : data.year),
      tags: toStringArray(data.tags),
      prompt: sections.prompt,
      answer: sections.answer,
      solution: sections.solution
    });
  }

  problems.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return problems;
}

async function build() {
  const template = await fs.readFile(TEMPLATE_PATH, 'utf8');
  const indexTemplate = await fs.readFile(path.join(SRC_DIR, 'index.html'), 'utf8');
  const problems = await loadProblems();

  await fs.emptyDir(DIST_DIR);
  await fs.copy(ASSETS_DIR, path.join(DIST_DIR, 'assets'));
  await fs.copy(path.join(SRC_DIR, 'app.js'), path.join(DIST_DIR, 'app.js'));
  await fs.outputFile(
    path.join(DIST_DIR, 'index.html'),
    withBase(indexTemplate),
    'utf8'
  );

  const index = [];

  for (const problem of problems) {
    const typeLabel = TYPE_LABELS[problem.type] || escapeHtml(problem.type);
    const rendered = applyTemplate(template, {
      TITLE: escapeHtml(problem.title),
      ID: escapeHtml(problem.id),
      TYPE: typeLabel,
      DIFFICULTY: escapeHtml(problem.difficulty),
      SOURCE: escapeHtml(problem.source),
      YEAR: escapeHtml(problem.year),
      KNOWLEDGE: renderTags(problem.knowledge, 'knowledge'),
      TAGS: renderTags(problem.tags, 'tag'),
      PROMPT: renderMarkdown(problem.prompt),
      ANSWER: renderMarkdown(problem.answer),
      SOLUTION: renderMarkdown(problem.solution)
    });

    await fs.outputFile(
      path.join(DIST_DIR, 'problem', `${problem.id}.html`),
      withBase(rendered),
      'utf8'
    );

    index.push({
      id: problem.id,
      title: problem.title,
      type: problem.type,
      knowledge: problem.knowledge,
      difficulty: problem.difficulty,
      source: problem.source,
      year: problem.year,
      tags: problem.tags,
      excerpt: makeExcerpt(problem.prompt)
    });
  }

  await fs.outputFile(
    path.join(DIST_DIR, 'search-index.json'),
    JSON.stringify(index, null, 2) + '\n',
    'utf8'
  );

  console.log(
    `构建完成：共生成 ${problems.length} 道题，BASE="${BASE}"，输出目录 ${DIST_DIR}`
  );
}

build().catch((error) => {
  console.error('构建失败：', error);
  process.exit(1);
});
