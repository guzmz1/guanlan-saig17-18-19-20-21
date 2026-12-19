import { chromium } from "playwright";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
fs.mkdirSync("work", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [1440, 390]) {
    const p = await browser.newPage({
      viewport: { width, height: 940 },
      locale: "zh-CN",
    });
    const problems = [];
    p.on("pageerror", (e) => {
      console.log(e);
      problems.push(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") {
        console.log(m.text().slice(0, 200));
        problems.push(m.text().slice(0, 100));
      }
    });
    p.on("request", (r) => {
      if (/^https?:/.test(r.url())) problems.push(r.url());
    });
    p.setDefaultTimeout(3400);
    await p.goto(pathToFileURL(path.resolve("docs/index.html")).href);
    const click = (name) => p.getByRole("button", { name }).first().click();
    const nav = (name) =>
      p.locator("nav").getByRole("button", { name }).click();
    await p.getByText("今日经营", { exact: true }).waitFor();
    await p.screenshot({ path: "work/home" + width + ".png" });
    await nav("扫码点单");
    await click("添加鱼籽炸酱面");
    await p.getByPlaceholder("如 M101").fill("M101");
    await click("提交订单");
    await click("后厨看板");
    await p.getByText(/T001/).first().waitFor();
    await nav("记账备料");
    await click("10 句压测");
    await p
      .getByText(/10\/10/)
      .first()
      .waitFor();
    await click("收起");
    await click("多笔示例");
    await click("确认入账");
    await p
      .getByText(/已记入本地账本/)
      .first()
      .waitFor();
    await nav("熟客会员");
    await click("M102");
    await click("测试拦截");
    await p
      .getByText(/拦截提醒/)
      .first()
      .waitFor();
    await nav("评价回复");
    await click("生成草稿");
    await click("确认发出");
    await p.getByText("9 条差评待处理").waitFor();
    await nav("海报图文");
    await click("鱼籽炸酱面");
    await p.locator("dialog[open]").waitFor();
    await click("关闭");
    for (let i = 0; i < 6; i++) {
      await p.locator("nav button").nth(i).click();
      await p.waitForTimeout(150);
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth),
        width,
        "overflow tab " + i,
      );
    }
    await p.reload();
    await p.getByText("今日经营", { exact: true }).waitFor();
    await p
      .getByText(/10 条差评待处理/)
      .first()
      .waitFor();
    assert.deepEqual(problems, []);
    console.log(width, "px OK · 6 tabs · no network");
    await p.close();
  }
} finally {
  await browser.close();
}
