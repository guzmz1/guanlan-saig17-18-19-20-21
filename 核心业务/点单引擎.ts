import { words } from "./菜单规则";
import { createHash } from "node:crypto";
import type { DB } from "./类型定义";
import { dateKey } from "./格式转换";

export function pos(db: DB, b: any) {
  if (b.action === "update") {
    const dish = db.menu.find((d) => d.id === b.id);
    if (!dish) throw Error("菜单未找到");
    for (const k of ["name", "description"] as const) {
      if (b[k] === undefined) continue;
      if (typeof b[k] !== "string") throw Error("请核对菜单");
      const v = b[k].normalize("NFKC").trim();
      if (
        !v ||
        v.length > (k === "name" ? 16 : 48) ||
        words.some((w) => v.replace(/[^\u4e00-\u9fff]/g, "").includes(w)) ||
        /[<>\n]|\d{7}/.test(v)
      )
        throw Error("请使用简短、客观的菜单说明");
      if (k === "name" && db.menu.some((x) => x !== dish && x.name === v))
        throw Error("菜单名称已存在");
      dish[k] = v;
    }
    if (b.soldOut !== undefined && typeof b.soldOut !== "boolean")
      throw Error("请核实供应状态");
    if (b.priceCents !== undefined) {
      if (
        !Number.isSafeInteger(b.priceCents) ||
        b.priceCents <= 0 ||
        b.priceCents > 999999
      )
        throw Error("价格需在 0.01 到 9999.99 元之间");
      dish.priceCents = b.priceCents;
    }
    if (b.soldOut !== undefined) dish.soldOut = b.soldOut;
    return "菜单已更新";
  }
  if (["start", "done", "finish", "cancel"].includes(b.action)) {
    const o = db.orders.find((d) => d.id === b.id);
    if (!o) throw Error("订单未找到");
    const prev = o.status ?? (o.done ? "已出餐" : "待制作");
    if (b.action === "start" && prev === "待制作") o.status = "制作中";
    else if (b.action === "done" && (prev === "制作中" || prev === "待制作"))
      o.status = "已出餐";
    else if (b.action === "finish" && prev === "已出餐") o.status = "已完成";
    else if (b.action === "cancel" && ["待制作", "制作中"].includes(prev)) {
      const m = db.members.find((m) => m.id === o.memberId),
        points = Math.floor(o.amountCents / 100);
      if (o.memberId && (!m || m.visits < 1 || m.points < points))
        throw Error("会员积分或消费次数不足，无法冲销，请店主核对");
      const idx = db.entries.findIndex(
        (e) =>
          e.id === o.id &&
          e.amountCents === o.amountCents &&
          e.kind === "income",
      );
      if (idx < 0) throw Error("原流水不匹配，请核对");
      if (m) {
        m.visits--;
        m.points -= points;
      }
      db.entries.splice(idx, 1);
      o.status = "已取消";
    } else throw Error("订单进度已变更，请核对");
    o.done = ["已出餐", "已完成", "已取消"].includes(o.status);
    return o.id + " · " + o.status;
  }
  if (
    b.action !== "order" ||
    !Array.isArray(b.items) ||
    !b.items.length ||
    b.items.length > db.menu.length
  )
    throw Error("请核实所选菜品");
  let trackingHash: string | undefined;
  if (b.trackingToken !== undefined) {
    if (
      typeof b.trackingToken !== "string" ||
      !/^[a-f0-9]{32}$/.test(b.trackingToken)
    )
      throw Error("请刷新后再下单");
    trackingHash = createHash("sha256").update(b.trackingToken).digest("hex");
    const previous = db.orders.find((o) => o.trackingHash === trackingHash);
    if (previous) throw Error("这次提交已收到，请核对订单进度");
  }
  const takeaway = b.takeaway === true;
  if (
    !takeaway &&
    (typeof b.table !== "string" || !/^[A-Za-z]?\d{1,3}$/.test(b.table))
  )
    throw Error("请填写桌号，如 01 或 A3");
  const member = db.members.find((m) => m.id === b.memberId);
  if (b.memberId && !member) throw Error("会员号无效");
  if (
    member?.guestHash &&
    member.guestHash !==
      createHash("sha256")
        .update(String(b.memberToken || ""))
        .digest("hex")
  )
    throw Error("请使用入会设备绑定此会员卡");
  const seen = new Set();
  const items = b.items.map((line: any) => {
    const d = db.menu.find((item) => item.id === line.id);
    if (
      !d ||
      seen.has(line.id) ||
      !Number.isInteger(line.qty) ||
      line.qty < 1 ||
      line.qty > 99
    )
      throw Error("请核实菜品和数量");
    seen.add(d.id);
    if (d.soldOut) throw Error(d.name + "已售罄，请移除");
    if (line.priceCents !== undefined && d.priceCents !== line.priceCents)
      throw Error("价格已更新，请核对再下单");
    return { ...d, qty: line.qty as number };
  }) as DB["orders"][number]["items"];
  const amountCents = items.reduce((n, d) => n + d.qty * d.priceCents, 0);
  const id = "T" + String(db.orders.length + 1).padStart(3, "0");
  db.orders.unshift({
    id,
    items,
    amountCents,
    done: false,
    status: "待制作",
    trackingHash,
    memberId: member?.id,
    time: new Date().toISOString(),
    table: takeaway ? "" : b.table,
    takeaway,
  });
  db.entries.unshift({
    id,
    date: dateKey(),
    amountCents,
    kind: "income",
    label: "点单 " + id,
    portions: items.reduce(
      (n, d) => n + (d.category === "面食" ? d.qty : 0),
      0,
    ),
  });
  if (member) {
    member.visits++;
    member.points += Math.floor(amountCents / 100);
  }
  return "后厨已收单 · " + id;
}
