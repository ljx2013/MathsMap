import fs from 'fs-extra';
import { glob } from 'glob';
import matter from 'gray-matter';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PROBLEMS_DIR = path.join(ROOT, 'content', 'problems');

const VALID_TYPES = new Set(['single', 'multiple', 'blank', 'solution', 'proof', 'truefalse']);
const MAX_IMAGE_BYTES = 500 * 1024;

let errorCount = 0;
let warningCount = 0;

function error(file, message) {
  errorCount++;
  console.error(`[错误] ${file}: ${message}`);
}

function warn(file, message) {
  warningCount++;
  console.warn(`[警告] ${file}: ${message}`);
}

function isEmpty(value) {
  if (value == null) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

function stripCode(markdown) {
  return String(markdown)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/`[^`\n]*`/g, ' ');
}

function resolveImageTarget(rawPath, fileDir) {
  const cleaned = rawPath.trim().split(/\s+/)[0].replace(/^<|>$/g, '').split(/[?#]/)[0];
  if (!cleaned) return null;
  if (/^(https?:|data:)/i.test(cleaned)) return null;

  const candidates = cleaned.startsWith('/')
    ? [path.resolve(ROOT, cleaned.replace(/^\/+/, ''))]
    : [
        path.resolve(fileDir, cleaned),
        path.resolve(ROOT, cleaned.replace(/^\.?\//, ''))
      ];

  return candidates;
}

async function checkImages(file, fileDir, body) {
  const imageRe = /!\[([^\]]*)\]\(([^)]+)\)/g;
  for (const match of String(body).matchAll(imageRe)) {
    const candidates = resolveImageTarget(match[2], fileDir);
    if (!candidates) continue;

    let existing = null;
    for (const candidate of candidates) {
      try {
        const stat = await fs.stat(candidate);
        if (stat.isFile()) {
          existing = { path: candidate, size: stat.size };
          break;
        }
      } catch (e) {
        // 继续尝试下一个候选路径
      }
    }

    if (!existing) {
      error(file, `图片不存在：${match[2].trim()}（尝试路径：${candidates.join('、')}）`);
    } else if (existing.size > MAX_IMAGE_BYTES) {
      warn(
        file,
        `图片超过 500KB（${(existing.size / 1024).toFixed(1)}KB）：${path.relative(ROOT, existing.path)}`
      );
    }
  }
}

function checkLatex(file, body) {
  const cleaned = stripCode(body);
  const dollarCount = (cleaned.match(/\$/g) || []).length;
  if (dollarCount % 2 === 1) {
    warn(file, `正文中 $ 数量为奇数（${dollarCount} 个），请检查公式是否闭合`);
  }
}

async function validate() {
  const files = await glob('*.md', { cwd: PROBLEMS_DIR });
  const seenIds = new Map();

  console.log(`开始校验 ${files.length} 个题目文件…`);

  if (files.length === 0) {
    warn('content/problems', '未找到任何题目 Markdown 文件');
  }

  for (const file of files.sort()) {
    const fullPath = path.join(PROBLEMS_DIR, file);
    const fileDir = path.dirname(fullPath);
    let data;
    let content;

    try {
      const raw = await fs.readFile(fullPath, 'utf8');
      const parsed = matter(raw);
      data = parsed.data;
      content = parsed.content;
    } catch (e) {
      error(file, `文件解析失败：${e.message}`);
      continue;
    }

    for (const field of ['id', 'title', 'type', 'knowledge', 'difficulty']) {
      if (isEmpty(data[field])) {
        error(file, `缺少必填字段或字段为空：${field}`);
      }
    }

    if (!isEmpty(data.id)) {
      const id = String(data.id);
      if (seenIds.has(id)) {
        error(file, `题目 id 重复："${id}"，首次出现于 ${seenIds.get(id)}`);
      } else {
        seenIds.set(id, file);
      }
    }

    if (!isEmpty(data.type) && !VALID_TYPES.has(data.type)) {
      error(file, `题型 type 不合法："${data.type}"，允许值：${[...VALID_TYPES].join(', ')}`);
    }

    if (data.knowledge !== undefined && !Array.isArray(data.knowledge)) {
      error(file, '字段 knowledge 必须是数组');
    }

    if (data.tags !== undefined && !Array.isArray(data.tags)) {
      warn(file, '字段 tags 建议为数组');
    }

    if (!isEmpty(data.difficulty)) {
      const d = data.difficulty;
      if (!Number.isInteger(d) || d < 1 || d > 5) {
        error(file, `难度 difficulty 必须是 1-5 的整数，当前值：${JSON.stringify(d)}`);
      }
    }

    await checkImages(file, fileDir, content);
    checkLatex(file, content);
  }

  console.log(`校验完成：${files.length} 个文件，${errorCount} 个错误，${warningCount} 个警告。`);

  if (errorCount > 0) {
    process.exit(1);
  }
}

validate().catch((e) => {
  console.error('校验脚本执行失败：', e);
  process.exit(1);
});
