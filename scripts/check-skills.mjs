#!/usr/bin/env node
// 校验技能集结构：frontmatter、目录名、重名、README 覆盖与相对链接可达。
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const SKILLS_DIR = join(ROOT, 'skills')
const CATEGORIES = ['guide', 'baseline', 'ui', 'behavior', 'quality', 'workflow']

const failures = []
const skills = []

function parseFrontmatter(file, where) {
  const text = readFileSync(file, 'utf8')
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
  if (!match) {
    failures.push(`${where}: 缺少 frontmatter 块`)
    return null
  }
  const map = {}
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (!kv) {
      failures.push(`${where}: frontmatter 无法解析行: ${line}`)
      continue
    }
    map[kv[1]] = kv[2].replace(/^['"]|['"]$/g, '').trim()
  }
  for (const key of ['name', 'description']) {
    if (!map[key]) failures.push(`${where}: frontmatter 缺少非空 ${key}`)
  }
  return map
}

function listMarkdownLinks(file) {
  const text = readFileSync(file, 'utf8')
  const links = []
  const re = /\[[^\]]*\]\(([^)]+)\)/g
  let m
  while ((m = re.exec(text))) {
    let target = m[1].trim()
    if (/^(https?:|mailto:|#)/.test(target)) continue
    target = target.split('#')[0].split('?')[0]
    if (!target) continue
    links.push(target)
  }
  return links
}

function checkLinks(file, where) {
  for (const target of listMarkdownLinks(file)) {
    const abs = resolve(dirname(file), decodeURIComponent(target))
    if (!existsSync(abs)) {
      failures.push(`${where}: 链接目标不存在 -> ${target}`)
    } else if (!statSync(abs).isFile() && !statSync(abs).isDirectory()) {
      failures.push(`${where}: 链接目标非法 -> ${target}`)
    }
  }
}

const seen = new Map()

for (const entry of readdirSync(SKILLS_DIR, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue
  const cat = entry.name
  if (!CATEGORIES.includes(cat)) failures.push(`skills/${cat}: 未登记的分类目录`)
  const catDir = join(SKILLS_DIR, cat)
  if (!existsSync(join(catDir, 'README.md'))) failures.push(`skills/${cat}: 缺少 README.md`)

  for (const sub of readdirSync(catDir, { withFileTypes: true })) {
    if (!sub.isDirectory()) continue
    const name = sub.name
    const where = `skills/${cat}/${name}/SKILL.md`
    const file = join(catDir, name, 'SKILL.md')
    if (!existsSync(file)) {
      failures.push(`${where}: 缺少 SKILL.md`)
      continue
    }
    const fm = parseFrontmatter(file, where)
    if (!fm) continue
    if (fm.name !== name) failures.push(`${where}: name(${fm.name}) 与目录名(${name})不一致`)
    if (seen.has(fm.name)) {
      failures.push(`${where}: 技能名重复（已出现在 ${seen.get(fm.name)}）`)
    } else {
      seen.set(fm.name, where)
    }
    skills.push({ category: cat, name, file })
  }
}

for (const cat of CATEGORIES) {
  if (!existsSync(join(SKILLS_DIR, cat))) failures.push(`skills/${cat}: 分类目录不存在`)
}

// README 覆盖：根 README、总索引、分类 README。
const rootReadme = join(ROOT, 'README.md')
const skillsReadme = join(SKILLS_DIR, 'README.md')
for (const file of [rootReadme, skillsReadme]) {
  const where = relative(ROOT, file)
  if (!existsSync(file)) {
    failures.push(`${where}: 文件不存在`)
    continue
  }
  checkLinks(file, where)
  const text = readFileSync(file, 'utf8')
  for (const s of skills) {
    if (!text.includes(`${s.name}/SKILL.md`)) {
      failures.push(`${where}: 未链接技能 ${s.name}`)
    }
  }
}

for (const cat of CATEGORIES) {
  const file = join(SKILLS_DIR, cat, 'README.md')
  if (!existsSync(file)) continue
  const where = relative(ROOT, file)
  checkLinks(file, where)
  const text = readFileSync(file, 'utf8')
  for (const s of skills.filter((x) => x.category === cat)) {
    if (!text.includes(`${s.name}/SKILL.md`)) {
      failures.push(`${where}: 未链接本分类技能 ${s.name}`)
    }
  }
}

// 其他 Markdown（AGENTS.md 等）链接可达性。
const agentsMd = join(ROOT, 'AGENTS.md')
if (existsSync(agentsMd)) checkLinks(agentsMd, 'AGENTS.md')

if (failures.length > 0) {
  console.error(`✗ 校验失败（${failures.length} 项）:`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}

const byCat = CATEGORIES.map((c) => `${c}: ${skills.filter((s) => s.category === c).length}`).join(', ')
console.log(`✓ 校验通过：${skills.length} 个技能，${CATEGORIES.length} 个分类（${byCat}）`)
