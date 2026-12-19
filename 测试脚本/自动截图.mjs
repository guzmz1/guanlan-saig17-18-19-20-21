import "tsx/cjs";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
const require = createRequire(import.meta.url);
const initial = require("../核心业务/初始数据.ts").seed();
const url = "http://localhost:3017";
const state = async () => (await (await fetch(url + "/api/state")).json()).db;
if (!isDeepStrictEqual(await state(), initial))
  throw Error("截图仅适用于未操作过的初始演示环境，已停止以保留现有数据。");
const browser = await chromium.launch({ channel: "chrome" });
const errors = [];
async function page(width, height) {
  const p = await browser.newPage({
    viewport: { width, height },
    locale: "zh-CN",
    isMobile: width < 600,
    hasTouch: width < 600,
  });
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(8000);
  await p.goto(url + (width < 600 ? "/?guest=1" : "/"));
  return p;
}
const btn = (p, name) => p.getByRole("button", { name }).first();
const click = (p, name) => btn(p, name).click();
async function shot(p, id, name) {
  const dir = "docs/" + ({17:"赛题17·扫码点单",18:"赛题18·记账备料",19:"赛题19·评价回复",20:"赛题20·海报图文",21:"赛题21·熟客会员"})[id] + "/操作截图";
  await mkdir(dir, { recursive: true });
  await p.waitForTimeout(470);
  await p.screenshot({
    path: dir + "/" + name + ".png",
    fullPage: true,
    animations: "disabled",
  });
  console.log(id, name);
}
try {
  const owner = await page(1440, 1000);
  const opened = Date.now();
  const guest = await page(390, 844);
  const hit = (name) => click(owner, name);
  let id = 17;
  const save = (name) => shot(owner, id, name);
  await btn(guest, "添加鱼籽炸酱面").waitFor();
  assert.equal(await guest.locator("nav").count(), 0);
  await shot(guest, 17, "01-扫码菜单");
  await click(guest, "不辣的面");
  await guest
    .getByText(/不辣的面.*三鲜鱼籽面/)
    .first()
    .waitFor();
  await click(guest, "收起");
  await click(guest, "添加鱼籽炸酱面");
  await guest.getByPlaceholder("如 M101").fill("M101");
  await shot(guest, 17, "02-购物车");
  await hit("扫码点单");await hit("菜单管理");
  const price = owner.getByLabel("鱼籽炸酱面价格");
  const dish = guest.locator(".dish").first();
  async function sync(action, expected) {
    const start = Date.now();
    await hit(action);
    await dish.getByText(expected, { exact: true }).waitFor();
    console.log(action, expected, Date.now() - start, "ms");
  }
  await price.fill("19.65");
  await sync("改价", "¥19.65");
  await sync("标记售罄", "售罄");
  assert(await btn(guest, "提交订单").isDisabled());
  await sync("恢复供应", "¥19.65");
  await price.fill("18.00");
  await sync("改价", "¥18.00");
  assert(await btn(guest, "提交订单").isEnabled());
  await save("03-价格管理");
  await hit("后厨看板");
  const t = Date.now();
  await click(guest, "提交订单");
  await owner.locator(".pos").getByText(/T001/).first().waitFor();
  const duration = Date.now() - opened;
  console.log(
    "后厨收单耗时",
    Date.now() - t,
    "ms",
    "顾客页打开到收单",
    duration,
    "ms",
  );
  assert(duration <= 60000);
  assert.equal((await state()).orders[0].amountCents, 1800);
  await save("04-后厨看板");
  await hit("小票预览");
  await save("05-订单小票");
  await owner.reload();
  id = 18;
  await hit("记账备料");
  await save("01-每日记账");
  await owner.getByLabel("口语记账").fill("买鸡蛋三十二块五毛");
  await save("02-账单预览");
  await hit("10 句压测");
  await owner
    .getByText(/10\/10/)
    .first()
    .waitFor();
  await save("03-语音示例");
  await hit("收起");
  await hit("周报");
  await save("04-每周报表");
  await hit("降温");
  await save("05-备料建议");
  id = 21;
  await hit("熟客会员");
  await save("01-会员列表");
  await hit("M102");
  await save("02-会员授权");
  await hit("测试拦截");
  await owner
    .getByText(/拦截提醒/).filter({visible:true})
    .first()
    .waitFor();
  await save("03-发送拦截");
  await hit("M101");
  await hit("一键退订");
  await owner
    .getByText(/停止到店提醒/).filter({visible:true})
    .first()
    .waitFor();
  await save("04-一键退订");
  await hit("一键入会");
  await owner.getByText(/M131/).filter({visible:true}).first().waitFor();
  await save("05-自愿入会");
  id = 19;
  await hit("评价回复");
  await save("01-差评提醒");
  await hit(/^差评$/);
  await save("02-负面反馈");
  await hit("生成草稿");
  await btn(owner, "确认发出").waitFor();
  await save("03-回复草稿");
  await hit("确认发出");
  await owner
    .getByText(/本地模拟发出/).filter({visible:true})
    .first()
    .waitFor();
  await hit(/^已发出$/);
  await save("04-确认回复");
  await hit(/^好评$/);
  await save("05-正面反馈");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  const db = await state();
  const clean =
    db.orders.length <= 1 &&
    db.orders.every(
      (o) => o.id === "T001" && o.memberId === "M101" && o.amountCents === 1800,
    ) &&
    isDeepStrictEqual(
      db.entries.filter((e) => e.id !== "T001"),
      initial.entries,
    ) &&
    isDeepStrictEqual(db.menu, initial.menu) &&
    db.members.length <= 31 &&
    isDeepStrictEqual(
      db.members.filter((m) => !["M101", "M131"].includes(m.id)),
      initial.members.slice(1),
    ) &&
    db.logs.length <= 3 &&
    db.reviews.filter((r) => r.status !== "NEW").length <= 1;
  if (clean) {
    const res = await fetch(url + "/api/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset" }),
    });
    assert(res.ok);
    assert.deepEqual(await state(), initial);
  } else console.warn("检测到其他修改，保留当前现场。");
}

