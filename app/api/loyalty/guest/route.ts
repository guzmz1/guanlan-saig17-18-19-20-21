import { createHash } from "node:crypto";
import { mutate, read } from "@/核心业务/数据存储";
import { loyalty } from "@/核心业务/会员管理引擎";
import type { DB, Member } from "@/核心业务/类型定义";

const reply = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
function summary(m: Member) {
  const {
    id,
    points,
    visits,
    birthMonth,
    channel,
    consent,
    unsubscribed,
    couponUsed,
  } = m;
  return {
    id,
    points,
    visits,
    birthMonth,
    channel,
    consent,
    unsubscribed,
    couponUsed,
  };
}
export async function POST(req: Request) {
  try {
    const origin = req.headers.get("origin");
    if (
      !req.headers.get("content-type")?.startsWith("application/json") ||
      (origin && new URL(origin).host !== req.headers.get("host"))
    )
      return reply({ message: "请求来源不符" }, 403);
    const b = await req.json();
    if (
      !b ||
      typeof b.token !== "string" ||
      !/^[a-f0-9]{64}$/.test(b.token) ||
      Object.keys(b).some(
        (k) =>
          !["token", "action", "birthMonth", "channel", "consent"].includes(k),
      )
    )
      return reply({ message: "请使用本机会员卡" }, 400);
    const guestHash = createHash("sha256").update(b.token).digest("hex");
    const find = (db: DB) => db.members.find((m) => m.guestHash === guestHash);
    if (b.action === "view") {
      const member = find(read());
      return reply({ member: member ? summary(member) : null });
    }
    if (b.action !== "join" && b.action !== "unsubscribe")
      return reply({ message: "不支持的操作" }, 400);
    const result = mutate((db) => {
      let m = find(db);
      if (b.action === "join" && !m) {
        loyalty(db, {
          action: "join",
          birthMonth: b.birthMonth,
          channel: b.channel,
          consent: b.consent === true,
        });
        m = db.members[0];
        m.guestHash = guestHash;
      }
      if (!m) return null;
      if (b.action === "unsubscribe" && !m.unsubscribed)
        loyalty(db, { action: "unsubscribe", id: m.id });
      return summary(m);
    });
    return reply({ member: result });
  } catch {
    return reply({ message: "操作未完成，请检查入会信息或稍后重试" }, 400);
  }
}
