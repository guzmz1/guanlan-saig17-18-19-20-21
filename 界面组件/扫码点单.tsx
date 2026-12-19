"use client";
import { useState, useRef, useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  ChefHat,
  Minus,
  Plus,
  Volume2,
  ShoppingBasket,
  MessageCircle,
  SlidersHorizontal,
  Utensils,
} from "lucide-react";
import type { Props, Dish, Order } from "@/核心业务/类型定义";
import { money } from "@/核心业务/格式转换";

import { combo, parseNeeds } from "@/核心业务/菜品推荐";
import { GuestMembership } from "./熟客会员";
function Food({ id }: { id: string }) {
  const i = Number(id.slice(1));
  return (
    <div
      aria-label="AI 生成菜品示意图"
      role="img"
      className="foodPhoto"
      style={{
        backgroundPosition:
          ((i % 4) * 100) / 3 + "% " + Math.floor(i / 4) * 50 + "%",
      }}
    >
      <span>AI 生成</span>
    </div>
  );
}
function suggest(q: string, menu: Dish[]) {
  const budget = q.match(/(\d+)\s*(元|块|以内)/);
  const pool = menu.filter(
    (d) => !d.soldOut && (!budget || d.priceCents <= Number(budget[1]) * 100),
  );
  const word = q.match(
    /不辣|微辣|清淡|鱼籽|三鲜|汤面|牛肉|番茄|饮品|喝|酸梅|豆浆|小菜|黄瓜|卤蛋|面食|炸酱|热干面|香干|辣/,
  )?.[0];
  const matches = pool.filter(
    (d) =>
      !word ||
      (d.name + d.description + d.category).includes(
        word === "喝"
          ? "饮品"
          : word === "清淡"
            ? "清汤"
            : word === "辣"
              ? "微辣"
              : word,
      ),
  );
  if (/便宜|实惠/.test(q)) matches.sort((a, b) => a.priceCents - b.priceCents);
  return (
    matches
      .slice(0, 2)
      .map(
        (d) => d.name + " " + money(d.priceCents) + "，" + d.description + "。",
      )
      .join(" ") || "暂时没有匹配的在售菜品，可以换个预算或口味。"
  );
}
function Price({ d, act }: { d: Dish; act: Props["act"] }) {
  const [name, rename] = useState(d.name),
    [description, describe] = useState(d.description);
  const [p, set] = useState((d.priceCents / 100).toFixed(2));
  return (
    <div className="card row">
      <div style={{ width: "100%" }} className="row">
        <div style={{ width: 64 }}>
          <Food id={d.id} />
        </div>
        <b>{d.name}</b>
        <small className="badge">{d.category}</small>
      </div>
      <details style={{ width: "100%" }}>
        <summary style={{ cursor: "pointer" }}>编辑名称和介绍</summary>
        <div className="row my-2">
          <input
            aria-label="菜名"
            value={name}
            maxLength={16}
            onChange={(e) => rename(e.target.value)}
          />
          <input
            aria-label="菜品介绍"
            style={{ width: "100%" }}
            value={description}
            maxLength={48}
            onChange={(e) => describe(e.target.value)}
          />
          <button
            onClick={() =>
              act({ action: "update", id: d.id, name, description })
            }
          >
            保存菜单
          </button>
        </div>
      </details>
      ¥
      <input
        aria-label={d.name + "价格"}
        style={{ width: 88 }}
        value={p}
        inputMode="decimal"
        onChange={(e) => set(e.target.value)}
      />
      <button
        onClick={() => {
          if (!/^\d{1,4}(\.\d{1,2})?$/.test(p))
            return alert("请输入金额，至多两位小数");
          const [a, b = ""] = p.split(".");
          act({
            action: "update",
            id: d.id,
            priceCents: Number(a) * 100 + Number(b.padEnd(2, "0")),
          });
        }}
      >
        改价
      </button>
      <button
        className={d.soldOut ? "primary" : "danger"}
        onClick={() => act({ action: "update", id: d.id, soldOut: !d.soldOut })}
      >
        {d.soldOut ? "恢复供应" : "标记售罄"}
      </button>
    </div>
  );
}
export default function PosWorkbench({
  db: { menu, orders },
  act,
  url,
  guest,
  role = guest ? "guest" : "owner",
}: Props) {
  const [selection, T] = useState(0),
    [care, C] = useState(false),
    [cat, F] = useState("全部"),
    [bag, B] = useState<Record<string, number>>({}),
    [table, A] = useState("01"),
    [takeaway, W] = useState(false),
    [memberId, M] = useState(""),
    [q, Q] = useState(""),
    [ask, H] = useState(""),
    [receipt, R] = useState<Order>(),
    [busy, S] = useState(false);
  const tab =
    role === "kitchen"
      ? 1
      : guest
        ? 0
        : role === "cashier" && selection === 2
          ? 0
          : selection;
  const [needs, plan] = useState<ReturnType<typeof parseNeeds>>({}),
    [big, zoom] = useState(false),
    [sound, notify] = useState(false);
  const [token, track] = useState(""),
    [progress, show] = useState<{
      id: string;
      status: string;
      amountCents: number;
    } | null>(null);
  const sent = useRef({ body: "", token: "" });
  useEffect(() => {
    try {
      track(localStorage.getItem("txj-last-ticket") || "");
    } catch {}
  }, []);
  useEffect(() => {
    if (!token) return;
    let active = true,
      t: number;
    async function poll() {
      try {
        const r = await fetch("/api/pos/track", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        if (r.ok && active) {
          const value = await r.json();
          if (!active) return;
          show(value);
          if (!value || ["已完成", "已取消"].includes(value.status)) return;
        }
      } catch {}
      if (active) t = window.setTimeout(poll, 1200);
    }
    poll();
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [token]);
  const latest = useRef(orders[0]?.id);
  useEffect(() => {
    if (sound && tab === 1 && orders[0] && orders[0].id !== latest.current)
      speak(
        "后厨有新订单，" +
          (orders[0].takeaway ? "打包" : orders[0].table + "桌"),
        true,
      );
    latest.current = orders[0]?.id;
  }, [orders, sound, tab]);
  const proposal = needs.count !== undefined ? combo(needs, menu) : null;
  const items = menu
    .filter((d) => bag[d.id])
    .map(({ id, priceCents }) => ({ id, priceCents, qty: bag[id] }));
  const total = items.reduce((n, d) => n + d.priceCents * d.qty, 0),
    sold = menu.some((d) => bag[d.id] && d.soldOut);
  function speak(s: string, on = care) {
    if (on && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(s);
      u.lang = "zh-CN";
      window.speechSynthesis.speak(u);
    }
  }
  function change(d: Dish, a: number) {
    const n = Math.min(99, Math.max(0, (bag[d.id] || 0) + a));
    B({ ...bag, [d.id]: n });
    speak(
      d.name +
        n +
        "份，共" +
        (total + (n - (bag[d.id] || 0)) * d.priceCents) / 100 +
        "元",
    );
  }
  function count(d: Dish) {
    return (
      <span className="step">
        {!!bag[d.id] && (
          <>
            <button aria-label={"减少" + d.name} onClick={() => change(d, -1)}>
              <Minus size={16} />
            </button>
            <span className="posQty" key={bag[d.id]}>
              {bag[d.id]}
            </span>
          </>
        )}
        <button
          aria-label={"添加" + d.name}
          className="primary"
          disabled={d.soldOut || bag[d.id] >= 99}
          onClick={() => change(d, 1)}
        >
          <Plus size={17} />
        </button>
      </span>
    );
  }
  function answer(v: string) {
    H(v);
    Q("");
    const updated = parseNeeds(v, needs);
    plan(updated);
    speak(
      updated.count !== undefined
        ? combo(updated, menu).text
        : suggest(v, menu),
    );
  }
  return (
    <div className={care ? "pos large" : "pos"}>
      {!guest && role !== "kitchen" && (
        <div className="row posTabs">
          {["顾客点单", "后厨看板", "菜单管理"]
            .slice(0, role === "cashier" ? 2 : 3)
            .map((t, i) => {
              const Icon = [Utensils, ChefHat, SlidersHorizontal][i];
              return (
                <button
                  key={t}
                  className={tab === i ? "active" : ""}
                  onClick={() => T(i)}
                >
                  <Icon size={17} />
                  {t}
                  {i === 1 ? " · " + orders.filter((o) => !o.done).length : ""}
                </button>
              );
            })}
        </div>
      )}
      {tab === 0 ? (
        <div className={"counter " + (guest ? "mobile" : "")}>
          <div>
            {progress && (
              <div role="status" className="ticketStrip">
                <b>
                  最近订单 {progress.id} · {money(progress.amountCents)}
                </b>
                <span>{progress.status}</span>
              </div>
            )}
            {guest && <GuestMembership onBind={M} />}
            <div className="banner">
              <div>
                <small>陶仙居　·　武汉风味面馆</small>
                <h1>来碗鱼籽炸酱面</h1>
                <button
                  onClick={() => {
                    C(!care);
                    speak("关爱模式已开启。选择加号添加菜品。", !care);
                    if (care) window.speechSynthesis?.cancel();
                  }}
                >
                  <Volume2 size={17} />
                  {care ? "关闭关爱模式" : "关爱模式 · 大字播报"}
                </button>
              </div>
              <div className="bowl">
                <Food id="D0" />
              </div>
            </div>
            <form
              className="ask"
              onSubmit={(e) => {
                e.preventDefault();
                answer(q || "推荐");
              }}
            >
              <MessageCircle size={21} />
              <input
                aria-label="问菜单"
                placeholder={
                  proposal
                    ? "继续说「改成50元」或「不要饮料」"
                    : "问菜单，比如「三个人预算60元」"
                }
                value={q}
                onChange={(e) => Q(e.target.value)}
              />
              <button>帮我选</button>
            </form>
            {ask && (
              <div className="card recommendation">
                <p style={{ whiteSpace: "pre-line" }}>
                  {ask}　·　{proposal?.text ?? suggest(ask, menu)}
                </p>
                <div className="row">
                  {proposal && Object.keys(proposal.bag).length > 0 && (
                    <>
                      <button
                        className="primary"
                        onClick={() => {
                          if (items.length && !confirm("用当前搭配替换餐篮？"))
                            return;
                          B(proposal.bag);
                          speak("整套已加入餐篮");
                          document
                            .getElementById("basket")
                            ?.scrollIntoView({ block: "nearest" });
                        }}
                      >
                        一键加入餐篮
                      </button>
                      <button onClick={() => answer("换一套")}>换一套</button>
                    </>
                  )}
                  <button
                    onClick={() => {
                      H("");
                      plan({});
                    }}
                  >
                    收起
                  </button>
                </div>
              </div>
            )}
            <div className="row quickAsk">
              {["不辣的面", "15元以内", "推荐饮品", "三人60元，不辣"].map(
                (t) => (
                  <button
                    key={t}
                    onClick={() => {
                      Q(t);
                      answer(t);
                    }}
                  >
                    {t}
                  </button>
                ),
              )}
            </div>
            <div className="row filters">
              {["全部", "面食", "小菜", "饮品"].map((c) => (
                <button
                  key={c}
                  className={cat === c ? "active" : ""}
                  onClick={() => F(c)}
                >
                  {c}
                </button>
              ))}
            </div>
            <div className="dishes">
              {menu
                .filter((d) => cat === "全部" || cat === d.category)
                .map((d) => (
                  <div className="card dish" key={d.id}>
                    <div className="pic">
                      <Food id={d.id} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <b>{d.name}</b>
                      <p className="muted">{d.description}</p>
                      <div className="between">
                        <strong>
                          {d.soldOut ? "售罄" : money(d.priceCents)}
                        </strong>
                        {count(d)}
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
          <aside className="posSide">
            <div id="basket" className="card">
              <h2 className="row">
                <ShoppingBasket size={22} />
                我的餐篮
              </h2>
              <div className="modes">
                {["堂食", "打包"].map((t, i) => (
                  <button
                    className={takeaway === !!i ? "active" : ""}
                    key={t}
                    onClick={() => W(!!i)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="modes">
                {!takeaway && (
                  <label>
                    桌号
                    <input
                      value={table}
                      maxLength={4}
                      onChange={(e) => A(e.target.value)}
                    />
                  </label>
                )}
                <label>
                  会员号（选填）
                  <input
                    placeholder="如 M101"
                    value={memberId}
                    onChange={(e) => M(e.target.value.trim().toUpperCase())}
                  />
                </label>
              </div>
              {!items.length && (
                <div className="empty">
                  <ShoppingBasket size={36} />
                  <p>点击菜品旁的 + 加入餐篮</p>
                </div>
              )}
              {menu
                .filter((d) => bag[d.id])
                .map((d) => (
                  <div key={d.id} className="between line">
                    <div>
                      {d.name}
                      <br />
                      <small>
                        {d.soldOut
                          ? "已售罄，请移除"
                          : money(d.priceCents * bag[d.id])}
                      </small>
                    </div>
                    {count(d)}
                  </div>
                ))}
              <div className="between line">
                合计 <strong>{money(total)}</strong>
              </div>
              <button
                className="primary checkout"
                disabled={busy || sold || !items.length}
                onClick={async () => {
                  S(true);
                  const body = JSON.stringify({
                    items,
                    memberId,
                    table,
                    takeaway,
                  });
                  if (sent.current.body !== body)
                    sent.current = {
                      body,
                      token: Array.from(
                        crypto.getRandomValues(new Uint8Array(16)),
                        (v) => v.toString(16).padStart(2, "0"),
                      ).join(""),
                    };

                  if (
                    await act({
                      action: "order",
                      trackingToken: sent.current.token,
                      items,
                      memberId,
                      memberToken:
                        guest && memberId
                          ? (() => {
                              try {
                                return localStorage.getItem("txj-member-v1");
                              } catch {
                                return null;
                              }
                            })()
                          : undefined,
                      table,
                      takeaway,
                    })
                  ) {
                    track(sent.current.token);
                    try {
                      localStorage.setItem(
                        "txj-last-ticket",
                        sent.current.token,
                      );
                    } catch {}
                    sent.current.body = "";
                    if (guest) window.scrollTo({ top: 0, behavior: "smooth" });
                    B({});
                    M("");
                    speak("下单成功");
                  }
                  S(false);
                }}
              >
                提交订单
              </button>
            </div>
            {!guest && (
              <div className="card code">
                <QRCodeSVG value={url} size={112} marginSize={2} />
                <div>
                  <b>扫码点单</b>
                  <p className="muted">手机连接门店 Wi-Fi</p>
                  <a href={url} target="_blank" rel="noreferrer">
                    打开顾客页 ↗
                  </a>
                </div>
              </div>
            )}
          </aside>
          {!!items.length && (
            <a className="jump" key={total} href="#basket">
              查看餐篮　{items.reduce((a, d) => a + d.qty, 0)} 份　
              {money(total)}　›
            </a>
          )}
        </div>
      ) : tab === 1 ? (
        <div className={big ? "kitchen fullKitchen" : "kitchen"}>
          <div className="row" style={{ marginBottom: 16 }}>
            <h1 style={{ flex: 1, minWidth: 180 }}>后厨看板</h1>
            <button
              onClick={() => {
                notify(!sound);
                if (!sound) speak("新单提醒已开启", true);
              }}
            >
              {sound ? "关闭新单播报" : "开启新单播报"}
            </button>
            <button onClick={() => zoom(!big)}>
              {big ? "退出全屏" : "全屏大字"}
            </button>
          </div>
          {!orders.length && <div className="card empty">正在等待新订单</div>}
          <div className="grid3">
            {[...orders]
              .sort((a, b) => Number(a.done) - Number(b.done))
              .map((o) => (
                <div className="card" data-stage={o.status} key={o.id}>
                  <div className="between">
                    <h2>{o.takeaway ? "打包" : o.table + " 桌"}</h2>
                    <span className="badge">
                      {o.id} · {o.status ?? (o.done ? "已出餐" : "待制作")}
                    </span>
                  </div>
                  <p>{new Date(o.time).toLocaleTimeString("zh-CN")}</p>
                  {o.items.map((d) => (
                    <div className="between line" key={d.id}>
                      {d.name}
                      <b>× {d.qty}</b>
                    </div>
                  ))}
                  <div className="row">
                    <button onClick={() => R(o)}>小票预览</button>
                    {role !== "cashier" && !o.done && o.status !== "制作中" && (
                      <button
                        onClick={() => act({ action: "start", id: o.id })}
                      >
                        开始制作
                      </button>
                    )}
                    {role !== "cashier" &&
                      (o.status === "已出餐" || (!o.status && o.done)) && (
                        <button
                          className="primary"
                          onClick={() => act({ action: "finish", id: o.id })}
                        >
                          完成交付
                        </button>
                      )}
                    {role === "owner" && !o.done && (
                      <button
                        className="danger"
                        onClick={() =>
                          confirm(
                            "确认取消 " +
                              o.id +
                              "？将冲销收入、积分和消费次数。",
                          ) && act({ action: "cancel", id: o.id })
                        }
                      >
                        取消订单
                      </button>
                    )}
                    {role !== "cashier" && !o.done && (
                      <button
                        className="primary"
                        onClick={() => act({ action: "done", id: o.id })}
                      >
                        完成出餐
                      </button>
                    )}
                  </div>
                </div>
              ))}
          </div>
        </div>
      ) : (
        <>
          <h1>菜单管理</h1>
          <div className="grid2">
            {menu.map((d) => (
              <Price
                key={d.id + d.priceCents + d.name + d.description}
                d={d}
                act={act}
              />
            ))}
          </div>
        </>
      )}
      {receipt && (
        <div className="paper">
          <div className="card">
            <h2>
              陶仙居 · {receipt.id} ·{" "}
              {orders.find((x) => x.id === receipt.id)?.status}
            </h2>
            <p>
              {receipt.takeaway ? "打包" : receipt.table + " 桌"}　
              {new Date(receipt.time).toLocaleString("zh-CN")}
            </p>
            {receipt.items.map((d) => (
              <div key={d.id} className="between line">
                {d.name} × {d.qty}
                <b>{money(d.qty * d.priceCents)}</b>
              </div>
            ))}
            <h3>合计 {money(receipt.amountCents)}</h3>
            <div className="row">
              <button onClick={() => R(undefined)}>关闭</button>
              <button className="primary" onClick={() => window.print()}>
                打印小票
              </button>
            </div>
          </div>
        </div>
      )}
      <style>{`
.pos .between,.pos .step,.pos .code,.pos .dish,.pos .modes,.pos .ask,.pos .banner{display:flex;align-items:center;gap:10px}
.pos .between,.pos .banner{justify-content:space-between}
.pos .counter{display:grid;grid-template-columns:minmax(0,1fr) 326px;gap:22px}
.pos .banner{background:radial-gradient(circle at 82% 65%,#44816b,#154b3e 44%,#133c32);border-radius:20px;color:#fff;padding:24px 32px;position:relative;overflow:hidden}
.pos .banner>div:first-child{z-index:1}
.pos .banner h1{color:white;margin:6px 0 14px;font-size:32px;letter-spacing:2px}
.pos .banner small{color:#f1d392;letter-spacing:3px}
.pos .banner button{color:#154b3e;background:#fff8e5}
.pos .bowl{width:244px;transform:rotate(-10deg);position:absolute;right:6%;top:-6px;filter:drop-shadow(0 14px 10px #08281c77)}
.pos .ask{background:white;padding:7px 12px;border-radius:12px;margin-top:12px;border:1px solid #e6e2d7}
.pos .ask input{flex:1;min-width:0;border:none;background:transparent}
.pos .filters,.pos .modes{margin:16px 0}
.pos .posTabs{margin-bottom:18px}
.pos .dishes{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.pos .dish{padding:13px;gap:14px}
.pos .pic{width:31%;border-radius:13px;background:#f6e9cf;display:grid;align-items:center;aspect-ratio:1}
.pos .dish:nth-child(3n+2) .pic{background:#e4efdd}
.pos .dish:nth-child(3n+3) .pic{background:#fae0cb}
.pos .dish b{font-size:17px}
.pos .dish p,.pos .code p{font-size:13px;margin:5px 0 10px}
.pos strong{color:#b44420;font-size:19px}
.pos .step button{width:32px;height:32px;min-height:32px;border-radius:50%;padding:0}
.pos .step .primary{background:#ce5128;color:white;border:none}
.pos .modes>*{flex:1;min-width:0}
.pos label{font-size:13px}
.pos label input{width:100%;margin-top:6px}
.pos .empty{text-align:center;padding:36px 0;color:#74847c}
.pos .empty svg{display:inline-block;margin-bottom:10px}
.pos .line{border-top:1px dashed #ddd7c9;padding:14px 0}
.pos .checkout{width:100%;font-size:16px;padding:14px}
.pos .code{margin-top:16px;gap:16px}
.pos .code a{color:#156347;text-decoration:underline}
.pos .paper{position:fixed;inset:0;z-index:60;background:#142d2655;display:grid;place-items:center}
.pos .paper .card{width:min(94vw,360px)}
.pos .jump{display:none}
.pos.large :is(button,input,label,p,b,strong,.line,.step){font-size:21px}
.pos.large .step button{min-width:42px;min-height:42px}
.pos.large .dishes{grid-template-columns:1fr}
@media(max-width:1150px){.pos .dishes{grid-template-columns:1fr}.pos .pic{max-width:115px}}
@media(max-width:840px){.pos .counter{grid-template-columns:1fr}.pos .jump{display:block;position:sticky;bottom:10px;text-align:center;padding:12px;border-radius:14px;color:white;background:#164b3e}.pos #basket{scroll-margin-top:150px;margin-bottom:48px}}
@media(max-width:610px){.pos .banner{padding:18px}.pos .bowl{width:44%;right:-5%;top:10%}.pos .banner h1{font-size:23px}.pos .filters,.pos .posTabs{gap:5px}.pos .filters button,.pos .posTabs button{padding:8px;font-size:14px}.pos .posTabs svg{display:none}.pos .ask{padding:6px;gap:4px}.pos .ask input{font-size:14px}.pos .dish{gap:10px}.pos.large .pic{width:20%}.pos .step{gap:6px}}
 .pos .foodPhoto{width:100%;aspect-ratio:1;border-radius:13px;position:relative;background-image:url(/menu-ai.webp);background-size:400% 300%;overflow:hidden}
.pos .foodPhoto span{position:absolute;bottom:3px;right:4px;font-size:10px;line-height:1.6;padding:0 4px;border-radius:5px;color:white;background:#170e05a8}
.pos .banner{background:linear-gradient(108deg,#123b30 18%,#215841 68%,#78552a);isolation:isolate}
.pos .banner h1{font-family:STKaiti,KaiTi,serif;font-size:clamp(24px,3vw,41px);font-weight:bold;letter-spacing:2px}
.pos .bowl{width:52%;height:100%;right:0;top:0;transform:none;filter:none;mask-image:linear-gradient(90deg,transparent,#000 42%)}
.pos .bowl .foodPhoto{height:100%;border-radius:0;background-size:400% auto;background-position:0 10% !important}
.pos .bowl .foodPhoto span{right:12px;bottom:10px}
.pos .quickAsk{margin:9px 0}.pos .quickAsk button{font-size:13px;padding:5px 12px;background:#f9f9f2;color:#416153;border-radius:22px}
.pos .dish{align-items:stretch}.pos .dish>div:last-child{display:flex;flex-direction:column;justify-content:center}
.pos .pic{background:none!important;max-width:148px;align-self:center}.pos .dish p{font-size:14px}
.pos .dish b{font-size:18px}.pos .step button{height:37px;width:37px}
.pos .large .step button,.pos.large button{min-height:44px}
.pos.large .quickAsk button,.pos.large .filters button,.pos.large .ask input{font-size:18px}
.pos .posSide{position:sticky;top:12px;align-self:start;max-height:calc(100vh - 24px);overflow:auto}
@media(max-width:840px){.pos .posSide{position:static;max-height:none}.pos .guest-card{margin-top:10px}.pos .banner h1{font-size:22px}.pos .banner button{font-size:13px}.pos .bowl{width:48%}.pos .bowl .foodPhoto{background-size:400% auto;background-position:0 4% !important}.pos .quickAsk button{padding:6px 9px}.pos .dish{padding:10px}.pos .ask button{min-height:40px}.pos.large .banner button{font-size:18px}.pos.large .step button{width:44px}.pos.large .dish .between{flex-wrap:wrap}.pos.large .quickAsk{flex-wrap:wrap}}
.pos .ticketStrip{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:15px 20px;border-radius:14px;margin:12px 0;background:#165442;color:white}
.pos .ticketStrip span{color:#ffda8b;font-weight:bold}
.pos .recommendation{background:#fffaf0;margin-top:10px}.pos .recommendation .row{margin-top:12px}
.pos .fullKitchen{position:fixed;inset:0;z-index:48;background:#f1f3ee;padding:3%;font-size:23px;overflow:auto}
.pos .fullKitchen h2{font-size:29px}.pos .fullKitchen .badge,.pos .fullKitchen button{font-size:18px}
.pos .kitchen [data-stage]{border-top:5px solid #e59136}.pos .kitchen [data-stage=制作中]{border-color:#176951}
.pos .kitchen [data-stage=已出餐]{border-top-color:#61b188}
.pos .kitchen [data-stage=已取消],.pos .kitchen [data-stage=已完成]{border-top-color:#adb4b2;background:#f9faf7}
@media(prefers-reduced-motion:no-preference){.pos .posQty,.pos .jump,.pos .ticketStrip{animation:menuPulse .3s ease-out}.pos .step button:active{transform:scale(.85)}@keyframes menuPulse{from{opacity:.7;transform:scale(.94) translateY(5px)}to{opacity:1;transform:none}}}
@media print{body *{visibility:hidden}.pos .paper,.pos .paper *{visibility:visible}.pos .paper{background:white;position:absolute;display:block}.pos .paper button{display:none}}
`}</style>
    </div>
  );
}
