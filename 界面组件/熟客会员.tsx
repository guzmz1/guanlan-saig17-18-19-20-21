"use client";
import { useState, useEffect, useRef } from "react";
import { PieChart, Pie } from "recharts";
import {
  Bell,
  Gift,
  ShieldCheck,
  UserPlus,
  CakeSlice,
  Search,
} from "lucide-react";
import type { Props, Member } from "@/核心业务/类型定义";
import { repeatStats } from "@/核心业务/会员管理引擎";
import { money } from "@/核心业务/格式转换";

export default function LoyaltyWorkbench({ db, act }: Props) {
  const month = new Date().getMonth() + 1;
  const [birthMonth, birth] = useState(month),
    [consent, agree] = useState(false),
    [channel, via] = useState<Member["channel"]>("站内信");
  const [id, select] = useState(""),
    [query, search] = useState(""),
    [orderId, bind] = useState(""),
    [busy, lock] = useState(false);
  const { members, logs } = db,
    m = members.find((v) => v.id === id) || members[0];
  const { buyers, repeat, rate } = repeatStats(members);
  const filtered = members.filter((v) =>
    (v.id + v.name).includes(query.trim().toUpperCase()),
  );
  const orders = db.orders.filter((o) => o.status!=="已取消"&&o.memberId === m.id);
  const authorized = members.filter((v) => v.consent && !v.unsubscribed).length;
  function change(key: string) {
    select(key);
    bind("");
  }
  async function run(action: string) {
    if (busy) return;
    lock(true);
    try {
      const ok = await act(
        action === "join"
          ? { action, birthMonth, channel, consent }
          : { action, id: m.id, orderId },
      );
      if (ok && action === "join") {
        agree(false);
        search("");
        change("");
        via("站内信");
        birth(month);
      }
    } finally {
      lock(false);
    }
  }
  return (
    <div className="loyal">
      <div className="row">
        <h1>熟客会员</h1>
        <span className="badge">{members.length} 位会员</span>
      </div>
      <div className="grid2">
        <section className="card score">
          <PieChart width={116} height={116}>
            <Pie
              data={[
                { value: repeat, fill: "#ffd59c" },
                {
                  value: buyers - repeat || (!buyers ? 1 : 0),
                  fill: "#ffffff30",
                },
              ]}
              dataKey="value"
              stroke="none"
              innerRadius={41}
              outerRadius={53}
              startAngle={90}
              endAngle={-270}
              isAnimationActive={false}
            />
          </PieChart>
          <div>
            <b>累计复购率</b>
            <h2>{rate.toFixed(1)}%</h2>
            <p>
              复购 {repeat} 人 ÷ 消费 {buyers} 人 × 100%
            </p>
            <small>消费满两次计入复购，未消费会员不参与统计</small>
          </div>
        </section>
        <section className="card">
          <h3 className="row">
            <UserPlus size={19} /> 自愿入会
          </h3>
          <div className="row">
            生日月份
            <select
              aria-label="生日月份"
              value={birthMonth}
              onChange={(e) => birth(+e.target.value)}
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1} 月
                </option>
              ))}
            </select>
            <select
              aria-label="提醒渠道"
              value={channel}
              onChange={(e) => via(e.target.value as Member["channel"])}
            >
              <option>站内信</option>
              <option>短信</option>
            </select>
            <button
              className="primary"
              disabled={busy}
              onClick={() => run("join")}
            >
              一键入会
            </button>
          </div>
          <label className="row muted">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => agree(e.target.checked)}
            />{" "}
            我同意通过{channel}接收到店提醒（选填，随时退订）
          </label>
        </section>
      </div>
      <div className="directory">
        <section className="card">
          <h3>会员名册</h3>
          <label className="row">
            <Search size={17} />
            <input
              placeholder="搜索会员号"
              value={query}
              onChange={(e) => search(e.target.value)}
              style={{ flex: 1 }}
            />
          </label>
          <div className="people">
            {filtered.map((v) => (
              <button
                key={v.id}
                aria-pressed={v.id === m.id}
                onClick={() => change(v.id)}
              >
                <b>{v.id}</b>
                <span>{v.visits} 次消费</span>
                <small>
                  {v.unsubscribed ? "已退订" : v.consent ? v.channel : "未同意"}
                </small>
              </button>
            ))}
            {!filtered.length && "没有匹配的会员"}
          </div>
        </section>
        <section className="card">
          <div className="row">
            <h2>{m.name}</h2>
            <span className="badge">{m.id}</span>
            <span className="muted">累计消费 {m.visits} 次</span>
          </div>
          <div className="row muted">
            关联消费
            <select
              aria-label="关联消费"
              value={orderId}
              onChange={(e) => bind(e.target.value)}
            >
              <option value="">柜台兑换 · 不关联订单</option>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.time} · {money(o.amountCents)} · {o.id.slice(-5)}
                </option>
              ))}
            </select>
          </div>
          <div className="grid2">
            <div className="perk">
              <h3 className="row">
                <Gift size={19} /> {m.points} 积分
              </h3>
              <p>100 积分换卤蛋一枚</p>
              <button
                disabled={busy || m.points < 100}
                onClick={() => run("points")}
              >
                核销积分
              </button>
            </div>
            <div className="perk">
              <h3 className="row">
                <CakeSlice size={19} /> {m.birthMonth} 月生日券
              </h3>
              <p>生日月领酸梅汤一杯</p>
              <button
                disabled={busy || m.couponUsed || m.birthMonth !== month}
                onClick={() => run("coupon")}
              >
                {m.couponUsed
                  ? "已核销"
                  : m.birthMonth === month
                    ? "核销生日券"
                    : "未到生日月"}
              </button>
            </div>
          </div>
          <div className="row">
            <ShieldCheck size={18} />
            <b>
              {m.unsubscribed
                ? "已退订"
                : m.consent
                  ? "已授权 · " + m.channel
                  : "未同意提醒"}
            </b>
            <small className="muted">全店已授权 {authorized} 人</small>
          </div>
          <div className="row">
            <button
              className="primary"
              disabled={busy}
              onClick={() => run("remind")}
            >
              <Bell size={16} />
              {m.consent && !m.unsubscribed ? "模拟发送提醒" : "测试拦截"}
            </button>
            <button
              disabled={busy || m.unsubscribed}
              onClick={() => run("unsubscribe")}
            >
              一键退订
            </button>
          </div>
        </section>
      </div>
      <section className="card">
        <h3>操作日志</h3>
        <div className="records" aria-live="polite">
          {logs.map((line, i) => (
            <p key={i} className={line.includes("拦截") ? "danger" : "muted"}>
              {line}
            </p>
          ))}
          {!logs.length && (
            <p className="muted">
              暂无操作，入会、核销与提醒记录将显示在这里。
            </p>
          )}
        </div>
      </section>
      <style jsx>{`
        .loyal,
        .loyal section {
          display: grid;
          gap: 15px;
          align-content: start;
          min-width: 0;
        }
        .directory {
          display: grid;
          grid-template-columns: minmax(275px, 1fr) 2fr;
          gap: 18px;
        }
        .loyal .score {
          background: #104f40;
          color: white;
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 14px;
        }
        .score h2 {
          font: bold 41px/1.15 Arial;
          color: #ffd59c;
        }
        .score small {
          color: #d0e1dc;
        }
        .people,
        .records {
          overflow: auto;
          max-height: 310px;
        }
        .people button {
          width: 100%;
          justify-content: space-between;
          background: transparent;
          border-color: transparent;
          padding: 12px;
        }
        .people button[aria-pressed="true"] {
          background: #e0efe6;
          color: #145744;
        }
        .perk {
          background: #f4f5ef;
          padding: 17px;
          border-radius: 12px;
        }
        .perk + .perk {
          background: #fff0de;
          color: #85401d;
        }
        .perk p {
          margin: 6px 0 12px;
          font-size: 14px;
        }
        .records p {
          overflow-wrap: anywhere;
          padding: 8px;
          border-top: 1px solid var(--line);
        }
        @media (max-width: 760px) {
          .directory {
            grid-template-columns: 1fr;
          }
          .people {
            max-height: 154px;
          }
          .loyal .score {
            justify-content: center;
            text-align: center;
          }
          .perk {
            padding: 12px;
          }
        }
      `}</style>
    </div>
  );
}

type Card = Pick<
  Member,
  | "id"
  | "points"
  | "visits"
  | "birthMonth"
  | "channel"
  | "consent"
  | "unsubscribed"
  | "couponUsed"
>;
const storageKey = "txj-member-v1";
export function GuestMembership({ onBind }: { onBind: (id: string) => void }) {
  const [member, update] = useState<Card | null>(null);
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [channel, setChannel] = useState<Member["channel"]>("站内信");
  const [consent, agree] = useState(false);
  const [message, tell] = useState("");
  const [busy, lock] = useState(false);
  const pending = useRef(false);
  const details = useRef<HTMLDetailsElement>(null);
  async function run(action: "join" | "view" | "unsubscribe", initial = false) {
    if (pending.current) return;
    pending.current = true;
    lock(true);
    tell("");
    try {
      let token = localStorage.getItem(storageKey);
      if (!token && action === "join") {
        token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (c) =>
          c.toString(16).padStart(2, "0"),
        ).join("");
        localStorage.setItem(storageKey, token);
      }
      if (!token) {
        update(null);
        return;
      }
      const res = await fetch("/api/loyalty/guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "join"
            ? { action, token, birthMonth: month, channel, consent }
            : { action, token },
        ),
        signal: AbortSignal.timeout(8000),
      });
      const data = await res.json();
      if (!res.ok) {
        tell(data.message);
        return;
      }
      update(data.member);
      if (data.member) {
        if (initial || action === "join") onBind(data.member.id);
        if (action === "unsubscribe") tell("已退订，后续不再发送到店提醒。");
        if (action === "join") tell("会员号已填入餐篮。");
      } else {
        localStorage.removeItem(storageKey);
        agree(false);
        if (!initial) {
          onBind("");
          tell("未找到这张卡，请重新入会。");
        }
      }
    } catch {
      tell("请检查网络与浏览器本地存储权限，再试一次。");
    } finally {
      lock(false);
      pending.current = false;
    }
  }
  useEffect(() => {
    void run("view", true);
  }, []);
  return (
    <details
      className="guest-card"
      ref={details}
      onToggle={() => {
        if (details.current?.open && member) void run("view");
      }}
    >
      <summary>
        {member ? "我的会员卡 · " + member.id : "加入熟客会员"}
        <span>{member ? member.points + " 积分" : "自愿入会"}</span>
      </summary>
      {member ? (
        <div className="info">
          <div>
            累计消费 {member.visits} 次 · {member.points} 积分
          </div>
          <div>
            {member.birthMonth} 月生日券 ·{" "}
            {member.couponUsed
              ? "已核销"
              : member.birthMonth === new Date().getMonth() + 1
                ? "可到柜台兑换酸梅汤"
                : "生日当月可用"}
          </div>
          <div>
            {member.unsubscribed
              ? "已退订"
              : member.consent
                ? "已同意" + member.channel + "提醒"
                : "未授权到店提醒"}
          </div>
          <div className="row">
            <button
              disabled={busy}
              onClick={() => {
                onBind(member.id);
                tell("会员号已填入餐篮。");
              }}
            >
              使用此卡
            </button>
            <button disabled={busy} onClick={() => run("view")}>
              刷新积分
            </button>
            {member.consent && !member.unsubscribed && (
              <button disabled={busy} onClick={() => run("unsubscribe")}>
                一键退订
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="info">
          <div className="row">
            生日
            <select
              aria-label="会员生日月份"
              value={month}
              onChange={(e) => setMonth(+e.target.value)}
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option value={i + 1} key={i}>
                  {i + 1} 月
                </option>
              ))}
            </select>
            <select
              aria-label="到店提醒渠道"
              value={channel}
              onChange={(e) => setChannel(e.target.value as Member["channel"])}
            >
              <option>站内信</option>
              <option>短信</option>
            </select>
          </div>
          <label>
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => agree(e.target.checked)}
            />{" "}
            同意通过{channel}接收到店提醒（选填，随时退订）
          </label>
          <small>
            每满 1 元积 1 分，100
            积分兑卤蛋。会员卡保存在本机浏览器，清除数据会失去访问权限。提醒仅本地模拟。
          </small>
          <button
            className="primary"
            disabled={busy}
            onClick={() => run("join")}
          >
            一键入会
          </button>
        </div>
      )}
      {message && <p role="status">{message}</p>}
      <style jsx>{`
        .guest-card {
          background: #f2f6eb;
          border-radius: 12px;
          padding: 12px;
          margin: 12px 0;
          font-size: 14px;
        }
        .guest-card summary {
          cursor: pointer;
          font-weight: 600;
        }
        .guest-card summary span {
          float: right;
          color: var(--positive, #156347);
          font-weight: 500;
        }
        .guest-card .info {
          display: grid;
          gap: 10px;
          margin-top: 12px;
        }
        .guest-card label input {
          width: auto;
          margin: 0;
          vertical-align: middle;
        }
        .guest-card small {
          color: #52665d;
        }
        .guest-card button,
        .guest-card select {
          font-size: 13px;
          padding: 8px;
        }
        .guest-card p {
          margin-top: 10px;
          color: #145744;
        }
      `}</style>
    </details>
  );
}
