"use client";
import { useState } from "react";
import {
  ShieldCheck,
  MessageSquareText,
  Send,
  TriangleAlert,
  PenLine,
} from "lucide-react";
import type { Props } from "@/核心业务/类型定义";
import { classify, reviewTags } from "@/核心业务/评价处理引擎";

const filters = ["全部", "差评", "中评", "好评", "草稿", "已发出"];
export default function ReviewsWorkbench({ db, act }: Props) {
  const [filter, set] = useState("全部"),
    [id, select] = useState(""),
    [busy, lock] = useState(false);
  const [editing, edit] = useState(false);
  const [source, write] = useState("");
  const [dishId, pick] = useState(db.menu[0]?.id || "");
  const tags = reviewTags(source);
  async function receive() {
    lock(true);
    try {
      if (await act({ action: "import", dishId, tags })) {
        change(classify(source));
        write("");
        edit(false);
      }
    } finally {
      lock(false);
    }
  }
  const list = db.reviews
    .map((r) => ({ ...r, tone: classify(r.text) }))
    .sort((a, b) => filters.indexOf(a.tone) - filters.indexOf(b.tone));
  const pending = list.filter(
    (r) => r.tone === "差评" && r.status !== "CONFIRMED_SENT",
  ).length;
  const by = (key: string) =>
    list.filter(
      (r) =>
        key === "全部" ||
        key === r.tone ||
        (key === "草稿" && r.status === "DRAFT") ||
        (key === "已发出" && r.status === "CONFIRMED_SENT"),
    );
  const visible = by(filter);
  const current = visible.find((r) => r.id === id) || visible[0];
  function change(key: string) {
    set(key);
    select("");
  }
  async function post(action: string) {
    lock(true);
    try {
      await act({ action, id: current.id });
    } finally {
      lock(false);
    }
  }
  const colors = { 差评: "var(--negative,#b43f21)", 中评: "var(--neutral,#965908)", 好评: "var(--positive,#145744)" };
  return (
    <div className="reviews">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>外卖评价回复</h1>
        <span className="muted">
          本地分类 · 样本匹配 {list.filter((r) => r.tone === r.expected).length}{" "}
          / {list.filter((r) => r.expected).length}
        </span>
      </div>
      <div
        role="alert"
        className={"row " + (pending ? "danger" : "badge")}
        style={{ padding: "14px 18px", borderRadius: 12, margin: "16px 0" }}
      >
        <TriangleAlert size={20} />
        <b>{pending ? pending + " 条差评待处理" : "差评已全部处理"}</b>
        <span>草稿经店主确认后才计为已发出</span>
      </div>
      <div className="row">
        {filters.map((k) => (
          <button
            aria-label={k}
            key={k}
            className={k === filter ? "active" : ""}
            onClick={() => change(k)}
          >
            {k} <small>{by(k).length}</small>
          </button>
        ))}
      </div>
      <div style={{ marginTop: 12 }}>
        <button
          onClick={() => {
            edit(!editing);
            write("");
          }}
          disabled={busy}
        >
          {editing ? "取消读入" : "读入已有评价"}
        </button>
        {editing && (
          <div
            className="card"
            style={{ marginTop: 12, display: "grid", gap: 12 }}
          >
            <label>
              关联菜品　
              <select
                aria-label="关联菜品"
                value={dishId}
                onChange={(e) => pick(e.target.value)}
              >
                {db.menu.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <textarea
              rows={3}
              autoComplete="off"
              spellCheck={false}
              maxLength={500}
              value={source}
              aria-label="已有评价"
              placeholder="粘贴已有反馈，请先移除个人信息"
              onChange={(e) => write(e.target.value)}
            />
            <p className="muted">
              仅在当前页面提取标签，不保存原文。请核对摘要，未识别或不符时请人工处理。
            </p>
            <div className="row">
              {tags.length ? (
                <>
                  <b>{classify(source)}</b>
                  {tags.map((t) => (
                    <span className="badge" key={t}>
                      {t}
                    </span>
                  ))}
                </>
              ) : (
                <span>{source ? "未识别到明确反馈" : "等待输入"}</span>
              )}
              <button
                className="primary"
                style={{ marginLeft: "auto" }}
                onClick={receive}
                disabled={busy || !tags.length}
              >
                保存摘要
              </button>
            </div>
          </div>
        )}
      </div>
      {current ? (
        <div className="reviewBody">
          <div className="card inbox" key={filter}>
            {visible.map((r) => (
              <button
                key={r.id}
                aria-pressed={r === current}
                onClick={() => select(r.id)}
              >
                <span className="row">
                  <b style={{ color: colors[r.tone] }}>{r.tone}</b>
                  <strong>{r.dish}</strong>
                  <small style={{ marginLeft: "auto" }}>
                    {r.status === "NEW"
                      ? "待处理"
                      : r.status === "DRAFT"
                        ? "草稿"
                        : "已发出"}
                  </small>
                </span>
                <span className="muted">{r.text.slice(r.dish.length + 1)}</span>
              </button>
            ))}
          </div>
          <section className="card">
            <div className="row">
              <MessageSquareText size={20} />
              <h2>{current.expected ? "顾客反馈" : "反馈摘要"}</h2>
              <small className="muted">#{current.id}</small>
              <b style={{ marginLeft: "auto", color: colors[current.tone] }}>
                {current.tone}
              </b>
            </div>
            <blockquote
              style={{
                fontSize: 19,
                padding: "24px 0",
                borderBottom: "1px solid var(--line)",
              }}
            >
              {current.text}
            </blockquote>
            <div className="row" style={{ margin: "22px 0 14px" }}>
              <PenLine size={19} />
              <h3>
                {current.status === "CONFIRMED_SENT"
                  ? "已发出回复"
                  : "回复草稿"}
              </h3>
              {current.reply && <span className="badge">已通过隐私检查</span>}
            </div>
            <div
              style={{
                background: "var(--note,#f5f6ef)",
                padding: 20,
                borderRadius: 12,
                lineHeight: 2,
                minHeight: 140,
              }}
            >
              {current.reply || (
                <p className="muted">
                  根据菜品与配送细节起草回复。生成后请核对问题和处理方式，再决定是否发出。
                </p>
              )}
            </div>
            <p className="row muted" style={{ margin: "18px 0" }}>
              <ShieldCheck size={17} />
              仅使用菜单菜名与审核话术，保护顾客隐私
            </p>
            {current.status === "NEW" ? (
              <button
                className="primary"
                disabled={busy}
                onClick={() => post("draft")}
              >
                <PenLine size={16} />
                生成草稿
              </button>
            ) : current.status === "DRAFT" ? (
              <button
                className="primary"
                disabled={busy}
                onClick={() => post("confirm")}
              >
                <Send size={16} />
                确认发出
              </button>
            ) : (
              <span className="badge">已由店主确认 · 本地模拟发出</span>
            )}
          </section>
        </div>
      ) : (
        <div className="card" style={{ marginTop: 20 }}>
          暂无对应评价
        </div>
      )}
      <style>
        {
          ".reviewBody{display:grid;grid-template-columns:2fr 3fr;gap:20px;margin-top:18px;align-items:start}.reviews .inbox{max-height:530px;overflow:auto;padding:8px}.reviews .inbox button{width:100%;display:block;text-align:left;border-color:transparent;padding:15px;background:transparent}.reviews .inbox button[aria-pressed=true]{background:#eaf2e9;border-color:#77a291}.reviews .inbox .muted{display:block;margin-top:8px;font-weight:400}@media(max-width:760px){.reviewBody{grid-template-columns:1fr}.reviews .inbox{max-height:190px}}"
        }
      </style>
    </div>
  );
}
