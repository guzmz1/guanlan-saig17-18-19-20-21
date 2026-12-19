"use client";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowUpRight,
  ClipboardList,
  Clock3,
  ChartNoAxesCombined,
  ScreenShare,
  Store,
} from "lucide-react";
import { money, dateKey } from "@/核心业务/格式转换";
import { report, prep, samples, parseLedger } from "@/核心业务/记账与备料引擎";
import { repeatStats } from "@/核心业务/会员管理引擎";
import { classify } from "@/核心业务/评价处理引擎";
import type { Props } from "@/核心业务/类型定义";

const steps = [
  "扫码问菜单，试三人不辣套餐",
  "核对新单、厨房收单和营业额",
  "说出两笔收支，查看备料依据",
  "核对入会、提醒拦截和退订",
  "处理差评并核对草稿与确认记录",
];
export default function Overview({
  db,
  url,
  team,
  backupTime,
  act,
  go,
  stage,
}: { go: (i: number) => void; stage: boolean } & Props) {
  const today = report(db.entries, 1),
    orders = db.orders.filter((o) => o.status !== "已取消");
  const ids = new Set(
    db.entries.filter((e) => e.date === dateKey()).map((e) => e.id),
  );
  const current = orders.filter((o) => ids.has(o.id));
  const sales = current.reduce((n, o) => n + o.amountCents, 0);
  const pending = orders.filter((o) => !o.done).length;
  const bad = db.reviews.filter(
    (r) => classify(r.text) === "差评" && r.status !== "CONFIRMED_SENT",
  ).length;
  const counts = new Map<string, number>();
  for (const o of current)
    for (const d of o.items)
      counts.set(d.name, (counts.get(d.name) || 0) + d.qty);
  const ranks = Array.from(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const trend = Array.from({ length: 7 }, (_, i) => {
    const day = dateKey(i - 6);
    const later = new Set(
      db.entries.filter((e) => e.date > day).map((e) => e.id),
    );
    const visits = new Map<string, number>();
    for (const o of orders)
      if (o.memberId && later.has(o.id))
        visits.set(o.memberId, 1 + (visits.get(o.memberId) || 0));
    return {
      day: day.slice(5),
      ...report(db.entries, 1, i - 6),
      rate: repeatStats(
        db.members.map((m) => ({
          ...m,
          visits: m.visits - (visits.get(m.id) || 0),
        })),
      ).rate,
    };
  });
  const peak = Math.max(...trend.map((t) => Math.max(t.income, t.expense)), 1);
  const [show, set] = useState(false),
    [since, start] = useState(0),
    [now, tick] = useState(Date.now()),
    [first, mark] = useState(0);
  useEffect(() => {
    if (!since || Date.now() - since > 300000) return;
    const t = setInterval(() => {
      tick(Date.now());
      if (Date.now() - since > 300000) clearInterval(t);
    }, 500);
    return () => clearInterval(t);
  }, [since]);
  useEffect(() => {
    if (since && !first && db.orders.some((o) => Date.parse(o.time) >= since))
      mark(Date.now());
  }, [db, since, first]);
  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  const staff = (code: string) => new URL(url).origin + "/#team=" + code;
  const list = db.reviews.filter((r) => r.expected);
  if (stage)
    return (
      <div className="grid2 stage">
        <section className="card text-center">
          <h1>扫码体验 · 陶仙居</h1>
          <p className="muted">请连接门店 Wi-Fi，计时开始后扫码下单</p>
          <QRCodeSVG
            value={url}
            size={330}
            marginSize={4}
            style={{ margin: "auto", maxWidth: "100%", height: "auto" }}
          />
          <a target="_blank" href={url} rel="noreferrer">
            {url}
          </a>
          <h2 aria-live="polite">
            {first
              ? "工作台已收到新单 · " +
                ((first - since) / 1000).toFixed(1) +
                " 秒"
              : since
                ? "等待顾客下单 · " + seconds + " 秒"
                : "准备开始"}
          </h2>
          <button
            className="primary"
            onClick={() => {
              mark(0);
              tick(Date.now());
              start(Date.now());
            }}
          >
            <Clock3 size={18} />
            {since ? "重新计时" : "开始五分钟演示"}
          </button>
          {since > 0 && (
            <button
              onClick={() => {
                start(0);
                mark(0);
              }}
            >
              结束演示
            </button>
          )}
        </section>
        <div className="space-y-4">
          <section className="card">
            <div className="row justify-between">
              <h2>现场演示</h2>
              <b>{since ? Math.max(0, 300 - seconds) : 300} 秒剩余</b>
            </div>
            {steps.map((s, k) => (
              <button
                className={
                  "demoStep " +
                  (since && Math.min(4, Math.floor(seconds / 60)) === k
                    ? "active"
                    : "")
                }
                key={s}
                onClick={() => go([0, 0, 1, 2, 3][k])}
              >
                0{k + 1}　{s}
                <ArrowUpRight size={16} />
              </button>
            ))}
            <p className="muted">
              计时从点击开始至工作台看到本轮新单。请单人演示，避免其他订单干扰。
            </p>
          </section>
          <section className="card">
            <h2>本地验收</h2>
            <p>
              口语文本解析　
              {
                samples.filter(([s, k, v]) => {
                  try {
                    const r = parseLedger(s);
                    return r.kind === k && r.amountCents === v;
                  } catch {
                    return false;
                  }
                }).length
              }{" "}
              / {samples.length}　·　评价分类　
              {
                list.filter((r) => classify(r.text) === r.expected).length
              } / {list.length}
            </p>
            <p>
              账单一致　
              {
                orders.filter((o) =>
                  db.entries.some(
                    (e) => e.id === o.id && e.amountCents === o.amountCents,
                  ),
                ).length
              }{" "}
              / {orders.length} 单　·　拦截记录　
              {db.logs.filter((l) => l.includes("拦截")).length} 次
            </p>
            <p className="muted">
              语音转写请现场实测。可在经营首页先备份，再重置沙盒。
            </p>
          </section>
        </div>
        <section className="card marketing">
          <h2>门店海报与图文 · #20</h2>
          <p className="muted">
            点图查看大图。AI 生成示意，标价为初始菜单快照。
          </p>
          <div>
            {[
              "鱼籽炸酱面",
              "武汉过早",
              "门店菜单",
              "图文 01–03",
              "图文 04–06",
            ].map((title, k) => (
              <a
                href={"/brand/0" + (k + 1) + ".webp"}
                target="_blank"
                key={title}
                rel="noreferrer"
              >
                <img src={"/brand/0" + (k + 1) + ".webp"} alt={title} />
                {title} ↗
              </a>
            ))}
          </div>
        </section>
      </div>
    );
  return (
    <div className="overview">
      <div className="market">
        <div>
          <small>武汉　/　陶仙居鱼籽炸酱面　·　{dateKey()}</small>
          <h1>今日经营</h1>
          <p>
            还有 {pending} 单待出餐，{bad} 条差评待处理
          </p>
          <div className="row mt-4">
            <button onClick={() => go(0)}>
              进入点单 <ArrowUpRight size={16} />
            </button>
            <button onClick={() => go(5)}>
              <ScreenShare size={17} />
              比赛演示
            </button>
          </div>
        </div>
        <span>AI 生成 · 门店意象</span>
      </div>
      <div className="numbers">
        {[
          ["今日营业额", money(today.income), "含补记及模拟流水", 1],
          ["收支结余", money(today.net), "支出 " + money(today.expense), 1],
          ["点单笔数", current.length + " 单", "点单收入 " + money(sales), 0],
          [
            "点单客单价",
            current.length ? money(Math.round(sales / current.length)) : "—",
            "按当日有效订单计算",
            0,
          ],
          [
            "熟客复购率",
            repeatStats(db.members).rate.toFixed(1) + "%",
            "累计消费至少两次",
            2,
          ],
        ].map(([label, v, note, k]) => (
          <button key={label} className="card" onClick={() => go(+k)}>
            <span>{label}</span>
            <strong>{v}</strong>
            <small>{note}</small>
          </button>
        ))}
      </div>
      <div className="grid2">
        <section className="card">
          <h2>
            <ChartNoAxesCombined />
            近七日收支
          </h2>
          <p className="muted">绿柱为收入，橙柱为支出。下排为累计复购率。</p>
          <div className="row chartBars">
            {trend.map((t) => (
              <div
                key={t.day}
                title={money(t.income) + " / " + money(t.expense)}
              >
                <small>{Math.round(t.income / 100)}</small>
                <div>
                  <i style={{ height: (t.income * 115) / peak }} />
                  <i style={{ height: (t.expense * 115) / peak }} />
                </div>
                <small>{t.day}</small>
                <b>{t.rate.toFixed(1)}%</b>
              </div>
            ))}
          </div>
          <p className="muted">
            复购率按会员累计次数扣除该日之后的有效订单回推。
          </p>
        </section>
        <section className="card">
          <h2>
            <ClipboardList />
            门店待办
          </h2>
          {[
            [0, "后厨待出餐", pending + " 单"],
            [3, "差评待确认", bad + " 条"],
            [
              1,
              "支出占营业额",
              today.income
                ? ((100 * today.expense) / today.income).toFixed(1) + "%"
                : "—",
            ],
            [
              2,
              "未消费 / 单次 / 复购",
              [0, 1, 2]
                .map(
                  (x) =>
                    db.members.filter((m) => Math.min(2, m.visits) === x)
                      .length,
                )
                .join(" / ") + " 人",
            ],
          ].map(([k, t, n]) => (
            <button key={t} className="taskLine" onClick={() => go(+k)}>
              {t}
              <b>{n}　↗</b>
            </button>
          ))}
        </section>
      </div>
      <div className="grid2">
        <section className="card">
          <h2>今日菜品销量</h2>
          {ranks.length ? (
            ranks.map(([name, n]) => (
              <div key={name} className="taskLine">
                {name}
                <strong>{n} 份</strong>
              </div>
            ))
          ) : (
            <p className="muted">还没有当日点单。下单后将按菜品份数排名。</p>
          )}
        </section>
        <section className="card">
          <h2>明日备料 · 模拟晴天</h2>
          <div className="row">
            {prep(db.entries, "晴天").map((p) => (
              <span className="badge" key={p.name}>
                {p.name} {p.kg} kg
              </span>
            ))}
          </div>
          <button className="mt-3" onClick={() => go(1)}>
            调整天气与查看用量
          </button>
        </section>
      </div>
      <details className="card">
        <summary>
          <Store size={18} /> 岗位入口、备份与操作记录
        </summary>
        <div className="row my-4">
          <button onClick={() => set(!show)}>
            {show ? "隐藏岗位码" : "显示岗位二维码"}
          </button>
          <button
            onClick={() =>
              confirm("立即让旧岗位入口失效？") && act({ action: "rotate" })
            }
          >
            更换岗位码
          </button>
          <button
            onClick={() =>
              (!backupTime || confirm("覆盖已有手动备份？")) &&
              act({ action: "backup" })
            }
          >
            备份当前数据
          </button>
          <button
            disabled={!backupTime}
            onClick={() =>
              confirm("还原会覆盖当前业务记录，确认还原？") &&
              act({ action: "restore" })
            }
          >
            还原备份
          </button>
          {backupTime && (
            <small>备份于 {new Date(backupTime).toLocaleString()}</small>
          )}
        </div>
        {show && team && (
          <div className="row">
            {(["cashier", "kitchen"] as const).map((k) => (
              <a key={k} href={staff(team[k])} target="_blank" rel="noreferrer">
                <QRCodeSVG size={170} value={staff(team[k])} marginSize={4} />
                {k === "kitchen" ? "后厨" : "收银"}专用入口 ↗
              </a>
            ))}
            <p>只向对应岗位展示，勿转发或公开投屏。</p>
          </div>
        )}
        <div className="max-h-72 overflow-auto">
          {db.audit?.map((a, i) => (
            <p key={i}>
              {new Date(a.time).toLocaleString()}　
              {
                {
                  owner: "店主",
                  guest: "顾客",
                  kitchen: "后厨",
                  cashier: "收银",
                }[a.actor]
              }{" "}
              · {a.action} {a.target}　{a.detail}
            </p>
          )) || "尚无操作记录"}
        </div>
      </details>
    </div>
  );
}
