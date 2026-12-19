import type { DB, Member } from "./类型定义";

export function repeatStats(members: Member[]) {
  const buyers = members.filter((m) => m.visits > 0).length;
  const repeat = members.filter((m) => m.visits >= 2).length;
  return { buyers, repeat, rate: buyers ? (repeat * 100) / buyers : 0 };
}
export function loyalty(
  db: DB,
  b: {
    action: string;
    id?: string;
    birthMonth?: number;
    channel?: Member["channel"];
    consent?: boolean;
    orderId?: string;
  },
) {
  const now = new Date();
  function log(id: string, text: string) {
    db.logs.unshift(
      now.toLocaleString("zh-CN", { hour12: false }) +
        " · " +
        id +
        " · " +
        text,
    );
    return text;
  }
  if (b.action === "join") {
    const { birthMonth, channel = "站内信" } = b;
    if (
      !birthMonth ||
      !Number.isInteger(birthMonth) ||
      birthMonth < 1 ||
      birthMonth > 12
    )
      throw Error("请选择生日月份");
    if (channel !== "站内信" && channel !== "短信") throw Error("提醒方式无效");
    const number =
      1 + db.members.reduce((a, m) => Math.max(a, Number(m.id.slice(1))), 100);
    const id = "M" + number;
    db.members.unshift({
      id,
      name: "食客 " + number,
      birthMonth,
      channel,
      points: 0,
      visits: 0,
      consent: b.consent === true,
      unsubscribed: false,
      couponUsed: false,
    });
    return log(
      id,
      "入会成功 · " +
        id +
        (b.consent === true ? " · 已授权" + channel : " · 未授权提醒"),
    );
  }
  const m = db.members.find((m) => m.id === b.id);
  if (!m) throw Error("未找到会员");
  if (b.action === "unsubscribe") {
    m.consent = false;
    m.unsubscribed = true;
    return log(m.id, "已退订，停止到店提醒");
  }
  if (b.action === "remind") {
    if (
      m.unsubscribed !== false ||
      m.consent !== true ||
      (b.channel !== undefined && b.channel !== m.channel)
    )
      return log(
        m.id,
        "拦截提醒 · " +
          (m.unsubscribed ? "已退订" : !m.consent ? "未同意" : "渠道未授权"),
      );
    return log(
      m.id,
      "模拟发送成功 · " +
        m.channel +
        " · 陶仙居欢迎您再来，记得出示会员号累计积分。",
    );
  }
  const order = b.orderId
    ? db.orders.find((o) => o.status!=="已取消"&&o.id === b.orderId && o.memberId === m.id)
    : undefined;
  if (b.orderId && !order) throw Error("订单与会员不匹配");
  const note = order ? " · 订单 " + order.id : " · 柜台兑换";
  if (b.action === "points") {
    if (m.points < 100) throw Error("积分不足");
    m.points -= 100;
    return log(m.id, "积分核销 −100 · 卤蛋一枚" + note);
  }
  if (b.action === "coupon") {
    if (m.birthMonth !== now.getMonth() + 1 || m.couponUsed)
      throw Error("生日券已使用或不在生日月");
    m.couponUsed = true;
    return log(m.id, "生日券核销 · 老武汉酸梅汤一杯" + note);
  }
  throw Error("无效操作");
}
