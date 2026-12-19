import fs from "node:fs";
import path from "node:path";
import { words } from "../核心业务/菜单规则";
let count = 0,
  hits = 0;
function scan(dir: string) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) { if(p===path.join("public","speech"))continue;
      if (
        ![".git", ".next", "node_modules", "work", "coverage", "dist"].includes(
          f.name,
        )
      )
        scan(p);
      continue;
    }
    if (
      !f.isFile() ||
      p === "AGENTS.md" ||
      /\.(gz|png|ico|docx|webp|jpe?g|tsbuildinfo|woff2?|gif|mp3|zip|pdf)$/i.test(p)
    )
      continue;
    count++;
    const lines = fs.readFileSync(p, "utf8").split(/\r?\n/);
    lines.forEach((line, i) => {
      const normalized = line
        .normalize("NFKC")
        .replace(/[\s\u200B-\u200D]/g, "");
      for (const word of words)
        if (normalized.includes(word)) {
          console.error(p, i + 1, word);
          hits++;
        }
    });
  }
}
scan(".");
console.log(
  "项目文本扫描（排除原始规范、二进制、依赖和构建目录）",
  count,
  "个文件，命中",
  hits,
);
if (hits) process.exitCode = 1;
