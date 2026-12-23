#!/usr/bin/env node
// 按分类列出全部技能。
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const SKILLS_DIR = join(ROOT, 'skills')
const CATEGORIES = ['guide', 'baseline', 'ui', 'behavior', 'quality', 'workflow']

let total = 0
for (const cat of CATEGORIES) {
  const catDir = join(SKILLS_DIR, cat)
  if (!existsSync(catDir)) continue
  const names = readdirSync(catDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(catDir, e.name, 'SKILL.md')))
    .map((e) => e.name)
    .sort()
  if (names.length === 0) continue
  console.log(`\n${cat} (${names.length})`)
  for (const name of names) {
    const text = readFileSync(join(catDir, name, 'SKILL.md'), 'utf8')
    const m = text.match(/^description:\s*(.+)$/m)
    const desc = m ? m[1].replace(/^['"]|['"]$/g, '') : ''
    console.log(`  - ${name}${desc ? ` — ${desc.split('；')[0].split('：')[0]}` : ''}`)
    total++
  }
}
console.log(`\n共 ${total} 个技能`)
