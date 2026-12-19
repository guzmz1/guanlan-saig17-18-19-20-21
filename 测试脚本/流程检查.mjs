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
const click = (p, name) => p.getByRole("button", { name }).first().click();
try {
  const guest = await page(390, 844),
    owner = await page(1440, 1000);
  await guest.locator("summary").first().click();
  const box = guest.getByRole("checkbox");
  assert.equal(await box.isChecked(), false);
  await box.check();
  await click(guest, "一键入会");
  await guest.getByText(/我的会员卡/).waitFor();
  assert.equal(await guest.getByPlaceholder("如 M101").inputValue(), "M131");
  await click(guest, "添加鱼籽炸酱面");
  await click(guest, "提交订单");
  await guest.getByText(/后厨已收单/).waitFor();
  await click(guest, "刷新积分");
  await guest.getByText(/累计消费 1 次/).waitFor();
  assert.equal((await state()).members[0].points, 18);
  await click(guest, "一键退订");
  await guest.getByText(/已退订，后续/).waitFor();
  assert((await state()).members[0].unsubscribed);
  console.log("顾客未默认勾选、入会、绑定、积分与退订通过");
  await click(owner, "评价回复");
  await click(owner, "读入已有评价");
  await owner.getByLabel("已有评价").fill("示例备注XYZ，面条坨了，送晚了");
  await click(owner, "保存摘要");
  await owner.getByText(/^11 条差评待处理$/).waitFor();
  assert(!JSON.stringify(await state()).includes("XYZ"));
  console.log("差评摘要、隐私过滤及提醒通过");
  const send = () =>
    fetch(url + "/api/pos", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "Idempotency-Key": "ad".repeat(16),
      },
      body: JSON.stringify({
        action: "order",
        items: [{ id: "D0", qty: 1 }],
        table: "88",
      }),
    });
  const result = await Promise.all([send(), send(), send()]);
  assert(result.every((r) => r.ok));
  const final = await state();
  assert.equal(final.orders.length, 2);
  assert.equal(final.entries.length, 62);
  assert.equal(final.members.length, 31);
  assert.equal(final.reviews.length, 51);
  assert.equal(final.logs.length, 2);
  assert.deepEqual(final.entries.slice(2), initial.entries);
  assert.deepEqual(final.members.slice(1), initial.members);
  assert.deepEqual(final.reviews.slice(1), initial.reviews);
  assert.deepEqual(final.menu, initial.menu);
  assert.deepEqual(errors, []);
  console.log("三个相同请求只新增一单、一笔收入");
  assert(
    (
      await fetch(url + "/api/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset" }),
      })
    ).ok,
  );
  assert.deepEqual(await state(), initial);
} finally {
  await browser.close();
}

