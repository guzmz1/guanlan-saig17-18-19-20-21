import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pos } from "../核心业务/点单引擎";
import { parseNeeds, combo } from "../核心业务/菜品推荐";
import type { Role } from "../核心业务/类型定义";

async function main() {
  const root = process.cwd();
  const work = path.resolve("work");
  fs.mkdirSync(work, { recursive: true });
  const isolated = fs.mkdtempSync(path.join(work, "qa-v3-"));
  process.chdir(isolated);
  try {
    const db = await import("../核心业务/数据存储");
    const file = path.join(isolated, "data", "taoxianju-db.json");
    const initial = db.read();
    assert(fs.existsSync(file));
    const needs = parseNeeds(
      "我们三个人，一个小孩不能吃辣，预算60块，帮我搭配一下",
    );
    assert.equal(needs.count, 3);
    assert.equal(needs.budget, 6000);
    assert(needs.child && needs.mild);
    const first = combo(needs, initial.menu);
    const next = combo(parseNeeds("换一套", needs), initial.menu);
    assert.notDeepEqual(first.bag, next.bag);
    for (const result of [first, next]) {
      const bag: Record<string, number> = result.bag;
      const list = initial.menu.filter((d) => bag[d.id]);
      assert.equal(
        list
          .filter((d) => d.category === "面食")
          .reduce((s, d) => s + bag[d.id], 0),
        3,
      );
      assert(
        list.every(
          (d) => !d.soldOut && !/辣/.test(d.description.replace(/不辣/g, "")),
        ),
      );
      assert(list.reduce((s, d) => s + bag[d.id] * d.priceCents, 0) <= 6000);
    }
    const sold = Object.keys(first.bag)[0];
    assert(
      !(
        sold in
        combo(
          needs,
          initial.menu.map((d) => ({ ...d, soldOut: d.id === sold })),
        ).bag
      ),
    );
    assert.deepEqual(
      combo(parseNeeds("预算改成1元", needs), initial.menu).bag,
      {},
    );
    console.log("多人推荐、口味、预算、售罄与追问通过");
    db.checkpoint(initial);
    const keys = db.team();
    const handler = db.endpoint(pos, ["order"]);
    const send = (role: Role, body: object, key?: string) => {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Host: "localhost:3017",
      };
      if (role === "owner") headers["x-tao-local"] = "yes";
      if (role === "kitchen" || role === "cashier")
        headers["x-team"] = keys[role];
      if (key) headers["Idempotency-Key"] = key;
      return handler(
        new Request("http://localhost:3017/api/pos", {
          method: "POST",
          headers,
          body: JSON.stringify(body),
        }),
      );
    };
    const order = {
      action: "order",
      table: "01",
      memberId: "M101",
      items: [{ id: "D0", qty: 2, priceCents: 1800 }],
    };
    const key = "1".repeat(32);
    const repeated = await Promise.all(
      Array.from({ length: 12 }, () => send("guest", order, key)),
    );
    assert(repeated.every((r) => r.ok));
    assert.equal(db.read().orders.length, 1);
    assert.equal(
      (await send("guest", { ...order, table: "02" }, key)).status,
      400,
    );
    const amount = 24;
    const distinct = await Promise.all(
      Array.from({ length: amount }, (_, i) =>
        send(
          "cashier",
          { ...order, table: String(i + 2) },
          i.toString(16).padStart(32, "0"),
        ),
      ),
    );
    assert(distinct.every((r) => r.ok));
    const live = db.read();
    db.validate(live);
    assert.equal(live.orders.length, amount + 1);
    assert.equal(live.entries.length, initial.entries.length + amount + 1);
    assert.equal(
      live.members[0].points,
      initial.members[0].points + (amount + 1) * 36,
    );
    assert.equal(
      live.members[0].visits,
      initial.members[0].visits + amount + 1,
    );
    console.log("单进程接口并发，12 次同编号只落 1 单，24 笔不同订单完整入账");
    const cancel = { action: "cancel", id: "T001" };
    for (const role of ["cashier", "kitchen", "guest"] as const) {
      assert.equal((await send(role, cancel)).status, 403);
      assert.equal(
        (await send(role, { action: "update", id: "D0", priceCents: 1 }))
          .status,
        403,
      );
    }
    assert.equal((await send("kitchen", order)).status, 403);
    assert((await send("owner", cancel)).ok);
    assert(!(await send("owner", cancel)).ok);
    const reversed = db.read();
    assert.equal(reversed.members[0].points, live.members[0].points - 36);
    assert.equal(reversed.members[0].visits, live.members[0].visits - 1);
    assert(!reversed.entries.some((e) => e.id === cancel.id));
    assert.equal(
      reversed.orders.find((o) => o.id === cancel.id)?.status,
      "已取消",
    );
    for (const action of ["start", "done", "finish"])
      assert((await send("kitchen", { action, id: "T002" })).ok);
    assert(!(await send("owner", { action: "cancel", id: "T002" })).ok);
    assert.equal(
      db.read().orders.find((o) => o.id === "T002")?.status,
      "已完成",
    );
    db.team(true);
    assert.equal(
      (await send("kitchen", { action: "start", id: "T003" })).status,
      403,
    );
    console.log("岗位权限、岗位码轮换、出餐进度、取消冲销通过");
    db.mutate(db.restore);
    assert.deepEqual(db.read(), initial);
    db.mutate((d) => {
      d.menu[0].priceCents += 1;
    });
    const saved = db.read();
    assert.throws(() =>
      db.mutate((d) => {
        d.menu[0].priceCents = -1;
      }),
    );
    assert.deepEqual(db.read(), saved);
    fs.writeFileSync(file, "{");
    const recovery = db.read();
    assert.deepEqual(recovery.menu, initial.menu);
    assert(fs.readdirSync("data").some((f) => f.endsWith(".damaged")));
    assert.equal(recovery.audit?.[0].action, "recover");
    console.log("手动还原、异常拒写、损坏隔离和自动回退通过");
  } finally {
    process.chdir(root);
    if (
      path.dirname(isolated) === work &&
      path.basename(isolated).startsWith("qa-v3-")
    )
      fs.rmSync(isolated, { recursive: true, force: true });
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
