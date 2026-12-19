import Appearance from "../界面组件/外观设置";
import { createRoot } from "react-dom/client";
import { useState, useRef } from "react";
import {
  Soup,
  LayoutDashboard,
  Utensils,
  BookOpen,
  Users,
  MessagesSquare,
  Images,
  RotateCcw,
} from "lucide-react";
import Overview from "../界面组件/经营总览";
import Pos from "../界面组件/扫码点单";
import Ledger from "../界面组件/记账备料";
import Members from "../界面组件/熟客会员";
import Reviews from "../界面组件/评价回复";
import { pos } from "../核心业务/点单引擎";
import { ledger } from "../核心业务/记账与备料引擎";
import { loyalty } from "../核心业务/会员管理引擎";
import { reviews, classify } from "../核心业务/评价处理引擎";
import { seed } from "../核心业务/初始数据";
const names = [
  "扫码点单",
  "记账备料",
  "熟客会员",
  "评价回复",
  "经营首页",
  "海报图文",
];
const ids = [17, 18, 21, 19, 0, 20],
  icons = [Utensils, BookOpen, Users, MessagesSquare, LayoutDashboard, Images];
const art = [
  "鱼籽炸酱面 · A2 海报",
  "武汉过早 · A2 海报",
  "陶仙居菜单 · A3",
  "小红书图文 01 – 03",
  "小红书图文 04 – 06",
];
function Gallery() {
  const [active, set] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const src = (k: number) => window.brandImages[k];
  return (
    <section className="showroom">
      <h1>武汉过早，一碗面的五种呈现</h1>
      <p>
        两张海报、一份菜单和六组图文。点击查看大图。AI
        生成示意，价格为演示快照。
      </p>
      <div>
        {art.map((name, k) => (
          <button
            key={name}
            className="card"
            onClick={() => {
              set(k);
              dialog.current?.showModal();
            }}
          >
            <img src={src(k)} alt={name} />
            {name} ↗
          </button>
        ))}
      </div>
      <dialog ref={dialog} onClick={() => dialog.current?.close()}>
        <button autoFocus>关闭 ×</button>
        <img src={src(active)} alt={art[active]} />
      </dialog>
    </section>
  );
}
function Demo() {
  const [db, update] = useState(seed),
    [index, set] = useState(4),
    [version, reset] = useState(0),
    [msg, show] = useState("");
  const timer = useRef(0);
  const go = (k: number) => {
    set(k);
    window.scrollTo(0, 0);
  };
  function feedback(s: string) {
    clearTimeout(timer.current);
    show(s);
    timer.current = window.setTimeout(() => show(""), 2800);
  }
  async function act(body: any) {
    try {
      const next = structuredClone(db);
      const message = [pos, ledger, loyalty, reviews][index](next, body);
      update(next);
      feedback(
        body.action === "order"
          ? "模拟下单成功 · 切换到后厨看板查看"
          : message || "演示记录已更新",
      );
      return true;
    } catch (e) {
      feedback(e.message);
      return false;
    }
  }
  const props = { db, role: "owner", guest: false, act, url: location.href };
  const Page = [Pos, Ledger, Members, Reviews][index];
  const pending = db.reviews.filter(
    (r) => classify(r.text) === "差评" && r.status !== "CONFIRMED_SENT",
  ).length;
  return (
    <>
      <header>
        <div className="brand">
          <Soup size={31} />
          陶仙居 <small>鱼籽炸酱面</small>
        </div>
        <nav>
          {[4, 0, 1, 2, 3, 5].map((k) => {
            const Icon = icons[k];
            return (
              <button
                key={k}
                className={index === k ? "active" : ""}
                aria-pressed={index === k}
                onClick={() => go(k)}
              >
                <Icon size={17} />
                {names[k]}
                {k === 3 && pending > 0 ? (
                  <span className="alertCount">{pending}</span>
                ) : ids[k] ? (
                  <small>#{ids[k]}</small>
                ) : null}
              </button>
            );
          })}
        </nav>
        <button
          onClick={() => {
            if (confirm("重新载入模拟数据？")) {
              update(seed());
              reset(version + 1);
              go(4);
              feedback("演示数据已恢复");
            }
          }}
        >
          <RotateCcw size={14} />
          重置体验
        </button>
        <Appearance/>
      </header>
      <main>
        <div className="demoNotice">
          <strong>互动演示</strong>
          <span>全部为模拟数据，刷新即重置。请勿输入真实信息。</span>
        </div>
        <div key={version}>
          {index === 4 ? (
            <Overview {...props} go={go} stage={false} />
          ) : index === 5 ? (
            <Gallery />
          ) : (
            <Page {...props} />
          )}
        </div>
        <footer>
          SAIG　/　T03　　陶仙居智慧小店　·　演示版不接收真实订单，不发送消息。
        </footer>
      </main>
      {msg && (
        <div role="status" className="toast">
          {msg}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Demo />);
