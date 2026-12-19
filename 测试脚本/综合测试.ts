import assert from "node:assert/strict";
import { seed } from "../核心业务/初始数据";
import { dateKey } from "../核心业务/格式转换";
import { pos } from "../核心业务/点单引擎";
import {
  ledger,
  report,
  samples,
  parseLedger,
  prep,
} from "../核心业务/记账与备料引擎";
import { loyalty, repeatStats } from "../核心业务/会员管理引擎";
import { reviews, safeReply, classify } from "../核心业务/评价处理引擎";
const db = seed();
assert.deepEqual(
  [
    db.menu.length,
    new Set(db.entries.map((e) => e.date)).size,
    db.members.length,
    db.reviews.length,
  ],
  [12, 30, 30, 50],
);
const [d] = db.menu,
  m = db.members[1],
  before = { ...m },
  order = {
    action: "order",
    items: [{ id: d.id, qty: 3 }],
    memberId: m.id,
    table: "A1",
  };
pos(db, { action: "update", id: d.id, priceCents: 1903, soldOut: true });
assert.throws(() => pos(db, order));
pos(db, { action: "update", id: d.id, soldOut: false });
assert.throws(() =>
  pos(db, { ...order, items: [{ ...order.items[0], priceCents: 1800 }] }),
);
assert.throws(() =>
  pos(db, { ...order, items: [{ ...order.items[0], qty: 1.1 }] }),
);
assert.equal(db.orders.length, 0);
pos(db, order);
const o = db.orders[0];
assert.equal(o.amountCents, 5709);
assert.equal(db.entries[0].amountCents, 5709);
assert.equal(db.entries[0].id, o.id);
assert.equal(m.visits, before.visits + 1);
assert.equal(m.points, before.points + 57);
pos(db, { action: "done", id: o.id });
assert(o.done);
console.log("#17 改价、售罄、订单金额、记账与积分联动通过");
assert.equal(samples.length, 10);
for (const [text, kind, c] of samples) {
  const parsed = parseLedger(text);
  assert.deepEqual([parsed.kind, parsed.amountCents], [kind, c], text);
}
ledger(db, { action: "add", text: "买面粉四十块五" });
assert.equal(db.entries[0].amountCents, 4050);
for (const days of [1, 7]) {
  const dates = Array.from({ length: days }, (_, i) => dateKey(-i));
  const total = (k: string) =>
    seed()
      .entries.filter((e) => dates.includes(e.date) && e.kind === k)
      .reduce((n, e) => n + e.amountCents, 0);
  const r = report(db.entries, days),
    inc = total("income") + 5709,
    exp = total("expense") + 4050;
  assert.deepEqual([r.income, r.expense, r.net], [inc, exp, inc - exp]);
}
assert.notDeepEqual(
  prep(db.entries, "晴天").map((v) => v.kg),
  prep(db.entries, "降温").map((v) => v.kg),
);
console.log("#18 口语文本解析 10/10，日报、周报、天气备料通过");
assert.deepEqual(repeatStats(db.members), { repeat: 21, buyers: 30, rate: 70 });
loyalty(db, { action: "join", birthMonth: 1 });
const id = db.members[0].id;
assert.match(loyalty(db, { action: "remind", id }), /拦截/);
const a = db.members.find((v) => v.id === "M101")!,
  send = () => loyalty(db, { action: "remind", id: a.id });
assert.match(send(), /成功/);
loyalty(db, { action: "unsubscribe", id: a.id });
assert.match(send(), /拦截/);
const balance = m.points;
loyalty(db, { action: "points", id: m.id, orderId: o.id });
assert.equal(m.points, balance - 100);
const coupon = () => loyalty(db, { action: "coupon", id: a.id });
coupon();
assert(a.couponUsed);
assert.throws(coupon);
console.log("#21 复购率、入会、退订、提醒拦截、积分及生日券通过");
assert.deepEqual(
  ["好评", "中评", "差评"].map(
    (k) => db.reviews.filter((r) => r.expected === k).length,
  ),
  [28, 12, 10],
);
const correct = db.reviews.filter(
  (r) => classify(r.text) === r.expected,
).length;
assert(correct >= 48);
assert.equal(safeReply("手机号 10000000000，地址 示例路 9 号"), false);
for (const r of db.reviews) {
  const send = () => reviews(db, { action: "confirm", id: r.id });
  assert.throws(send);
  reviews(db, { action: "draft", id: r.id });
  assert.equal(r.status, "DRAFT");
  assert(safeReply(r.reply));
  const reply = r.reply;
  r.reply += " 13800000000";
  assert.throws(send);
  r.reply = reply;
  send();
  assert.equal(r.status, "CONFIRMED_SENT");
  assert.throws(send);
}
console.log("#19 分类 " + correct + "/50，草稿、隐私、确认和防重复发送通过");

import { validate } from "../核心业务/数据存储";
validate(db);
const bad = structuredClone(db);
bad.orders[0].amountCents++;
assert.throws(() => validate(bad));
const simulation = seed();
pos(simulation, {
  action: "update",
  id: "D0",
  name: "鱼籽酱拌面",
  description: "另配黄瓜丝",
});
assert.equal(simulation.menu[0].name, "鱼籽酱拌面");
assert.throws(() => pos(simulation, { action: "update", id: "D0", name: "" }));
assert.equal(parseLedger("卖了三鲜鱼籽面二十碗，一碗二十二块").portions, 20);
assert.equal(parseLedger("采购黄瓜五斤，每斤三块六").amountCents, 1800);
reviews(simulation, {
  action: "import",
  dishId: "D1",
  tags: ["餐品变凉", "面条结团"],
});
assert.equal(classify(simulation.reviews[0].text), "差评");
assert.throws(() =>
  reviews(simulation, { action: "import", dishId: "D1", tags: ["任意原文"] }),
);
console.log("菜单修改、对账异常阻断、份数、进货和评价摘要验证通过");

import { parseBatch } from "../核心业务/记账与备料引擎";
assert.deepEqual(
  parseBatch(
    "今天买了二十斤面粉，一斤三块五，又买了五十个鸡蛋，一共四十块",
  ).map((e) => e.amountCents),
  [7000, 4000],
);
