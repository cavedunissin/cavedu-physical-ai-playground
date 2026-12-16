import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '..');
const OUT = path.join(ROOT, 'gitbook');
const LABS_DIR = path.join(OUT, 'labs');
const BASE_URL = 'https://cavedunissin.github.io/cavedu-physical-ai-playground/';

fs.mkdirSync(LABS_DIR, { recursive: true });

// Evaluate catalog.js in a clean VM context to extract LABS, LAB_GROUPS, CAVEDU_REFS, NVIDIA_REFS
const catalogSrc = fs.readFileSync(path.join(ROOT, 'catalog.js'), 'utf8');
const catalogCtx = vm.createContext({ Image: undefined });
vm.runInContext(
  catalogSrc + '\n;this.__EXPORT__ = { LABS, LAB_GROUPS, CAVEDU_REFS, NVIDIA_REFS };',
  catalogCtx
);
const { LABS, LAB_GROUPS, CAVEDU_REFS, NVIDIA_REFS } = catalogCtx.__EXPORT__;

// Extract RESEARCH_REFS, topics, m from tech-info.js safely via AST-free regex/VM extraction
const techSrc = fs.readFileSync(path.join(ROOT, 'tech-info.js'), 'utf8');
const extractConst = name => {
  const start = techSrc.indexOf(`const ${name} = {`);
  if (start < 0) return {};
  let depth = 0;
  let inStr = null;
  let esc = false;
  let i = techSrc.indexOf('{', start);
  const begin = i;
  for (; i < techSrc.length; i++) {
    const ch = techSrc[i];
    if (inStr) {
      if (esc) { esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') { inStr = ch; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        const objLit = techSrc.slice(begin, i + 1);
        return vm.runInNewContext('(' + objLit + ')');
      }
    }
  }
  return {};
};

const techM = extractConst('m');
const techTopics = extractConst('topics');
const researchRefs = extractConst('RESEARCH_REFS');

const DEEP_LINKS = {
  microduck: [
    ['鴨眼 POV ＋ 語意分割模式（Isaac Lab 視覺）', 'microduck.html?embed=1&view=head&vision=semantic'],
    ['深度圖感測模式（Depth Camera）', 'microduck.html?embed=1&view=iso&vision=depth'],
    ['零件分割模式（Part Segmentation）', 'microduck.html?embed=1&vision=part']
  ],
  parallel_rl: [
    ['健康 PPO 行走（Gen 180）', 'parallel-rl.html?embed=1&preset=healthy&gen=180'],
    ['Reward Hack #1：集體躺平省電', 'parallel-rl.html?embed=1&preset=flop'],
    ['Reward Hack #2：彈簧腿原地狂跳', 'parallel-rl.html?embed=1&preset=pogo'],
    ['Reward Hack #3：螃蟹側滾衝刺', 'parallel-rl.html?embed=1&preset=crab']
  ],
  softgrasp: [
    ['OnRobot SG-a 四指柔性爪抓草莓', 'soft-grasping.html?embed=1&target=berry&gripper=onrobot'],
    ['Robotiq 2F-85 抓雞蛋', 'soft-grasping.html?embed=1&target=egg&gripper=robotiq'],
    ['Festo Fin Ray 抓氣球', 'soft-grasping.html?embed=1&target=balloon&gripper=festo']
  ],
  gemini: [
    ['SO-101 單臂具身推理', 'gemini-robotics.html?embed=1&robot=so101'],
    ['Unitree Go2 四足導航推理', 'gemini-robotics.html?embed=1&robot=go2'],
    ['Pollen MicroDuck 雙足探索', 'gemini-robotics.html?embed=1&robot=microduck']
  ],
  industrial_arms: [
    ['UR10e ＋ Isaac ROS cuMotion 避障對照', 'industrial-arms.html?embed=1&arm=ur10e&cumotion=1'],
    ['KUKA LBR iiwa 14（7-DOF）', 'industrial-arms.html?embed=1&arm=iiwa14'],
    ['Franka FR3（7-DOF）', 'industrial-arms.html?embed=1&arm=fr3']
  ],
  world_models: [
    ['Meta V-JEPA 2 ＋ 背景干擾實測', 'world-models.html?embed=1&mode=jepa&distractor=1'],
    ['NVIDIA Cosmos 平行宇宙 3 條 Rollout 預演', 'world-models.html?embed=1&mode=cosmos']
  ]
};

function makeEmbedUrl(lab) {
  const rel = lab.href || `lab.html?id=${lab.id}`;
  const sep = rel.includes('?') ? '&' : '?';
  return `${BASE_URL}${rel}${sep}embed=1`;
}

function makeFullUrl(lab) {
  const rel = lab.href || `lab.html?id=${lab.id}`;
  return `${BASE_URL}${rel}`;
}

const groupOrder = LAB_GROUPS.filter(g => g.id !== 'all');
const summaryLines = [
  '# Table of contents',
  '',
  '* [CAVEDU Physical AI Playground 操作手冊](README.md)',
  ''
];

for (const grp of groupOrder) {
  const items = LABS.filter(l => l.group === grp.id);
  summaryLines.push(`## ${grp.label}（${items.length}）`);
  summaryLines.push('');
  for (const lab of items) {
    const fileRel = `labs/${lab.id}.md`;
    summaryLines.push(`* [${lab.name}](${fileRel})`);

    const embedUrl = makeEmbedUrl(lab);
    const fullUrl = makeFullUrl(lab);
    const ref = researchRefs[lab.id] || {};
    const topics = techTopics[lab.id] || [];
    const cRef = CAVEDU_REFS[lab.id];
    const nRef = NVIDIA_REFS[lab.id];
    const deepLinks = DEEP_LINKS[lab.id] || [];

    const md = [];
    md.push(`# ${lab.name}`);
    md.push('');
    md.push(`> **領域分類**：${lab.category} ｜ **技術標籤**：${(lab.tags || []).map(t => `\`${t}\``).join(' ')}`);
    md.push('');
    md.push(lab.desc);
    md.push('');
    md.push('## 即時互動實驗（GitBook 內嵌）');
    md.push('');
    md.push(`{% embed url="${embedUrl}" %}`);
    md.push(`CAVEDU Physical AI Playground — ${lab.name}`);
    md.push('{% endembed %}');
    md.push('');
    md.push(`- **全螢幕開啟**：[${fullUrl}](${fullUrl})`);
    md.push(`- **精簡內嵌網址**：\`${embedUrl}\``);
    md.push('');

    if (deepLinks.length) {
      md.push('## 教學情境快速切換（URL 預設參數）');
      md.push('');
      md.push('在 GitBook 講義的不同小節中，可直接嵌入以下預設狀態連結：');
      md.push('');
      for (const [label, relUrl] of deepLinks) {
        md.push(`- **${label}**：\`${BASE_URL}${relUrl}\``);
      }
      md.push('');
    }

    md.push('## 核心技術與物理原理');
    md.push('');
    if (ref.summary) {
      md.push(ref.summary);
      md.push('');
    }
    if (ref.keyTech?.length) {
      for (const t of ref.keyTech) md.push(`- ${t}`);
      md.push('');
    } else if (techM[lab.id]) {
      md.push(`- 技術模組：${techM[lab.id]}`);
      md.push('');
    }

    if (topics.length) {
      md.push('## 動手操作與課堂觀察題');
      md.push('');
      topics.forEach((tp, idx) => {
        md.push(`${idx + 1}. 觀察與調整：**${tp}**，記錄參數變化前後的指標差異。`);
      });
      md.push('');
    }

    if (ref.papers?.length || ref.sources?.length || cRef || nRef) {
      md.push('## 代表論文與官方技術來源');
      md.push('');
      if (ref.papers?.length) {
        md.push('### 代表論文（Key Papers）');
        for (const p of ref.papers) {
          md.push(`- [${p.title}](${p.url}) — *${p.venue}*`);
        }
        md.push('');
      }
      md.push('### 延伸教材與官方文件');
      if (cRef) md.push(`- CAVEDU 教學：[${cRef[0]}](${cRef[1]})`);
      if (nRef) md.push(`- 官方文件：[${nRef[0]}](${nRef[1]})`);
      if (ref.sources?.length) {
        for (const s of ref.sources) {
          md.push(`- [${s.label}](${s.url})`);
        }
      }
      md.push(`- [CAVEDU GitBook 完整教材庫](https://cavedu.gitbook.io/cavedu)`);
      md.push('');
    }

    fs.writeFileSync(path.join(LABS_DIR, `${lab.id}.md`), md.join('\n'), 'utf8');
  }
  summaryLines.push('');
}

const readmeMd = `# CAVEDU Physical AI Playground — GitBook 操作手冊

本目錄為 **CAVEDU Physical AI Playground（共 ${LABS.length} 個瀏覽器即時互動實驗）** 的 GitBook 專用教材結構，可直接透過 GitBook Git Sync 同步至 [https://cavedu.gitbook.io/cavedu](https://cavedu.gitbook.io/cavedu)，或單頁複製貼入既有課程章節。

## 如何於 GitBook 中嵌入互動實驗

1. **精簡內嵌模式（\`?embed=1\`）**：所有實驗頁面皆支援加上 \`?embed=1\`，會自動隱藏頁首導覽與底部說明，只保留 3D 舞台與右側控制台，並在右下角提供「全螢幕開啟 ↗」按鈕。
2. **GitBook Embed 語法**：
   \`\`\`markdown
   {% embed url="https://cavedunissin.github.io/cavedu-physical-ai-playground/microduck.html?embed=1&view=head&vision=semantic" %}
   {% endembed %}
   \`\`\`
3. **重新產生全部操作頁**：若新增實驗室，只需執行 \`node scripts/build-gitbook.mjs\` 即可自動更新 \`gitbook/SUMMARY.md\` 與全部 \`gitbook/labs/*.md\`。

## 實驗總覽

- **互動首頁**：[https://cavedunissin.github.io/cavedu-physical-ai-playground/](https://cavedunissin.github.io/cavedu-physical-ai-playground/)
- **CAVEDU GitBook**：[https://cavedu.gitbook.io/cavedu](https://cavedu.gitbook.io/cavedu)
- **實驗總數**：${LABS.length} 個免安裝瀏覽器實驗
`;

fs.writeFileSync(path.join(OUT, 'README.md'), readmeMd, 'utf8');
fs.writeFileSync(path.join(OUT, 'SUMMARY.md'), summaryLines.join('\n'), 'utf8');

console.log(`Generated GitBook docs: README.md, SUMMARY.md, and ${LABS.length} lab pages in gitbook/labs/`);
