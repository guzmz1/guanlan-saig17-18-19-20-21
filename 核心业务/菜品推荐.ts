import type { Dish } from "./类型定义";
import { money } from "./格式转换";
type Needs = {
  count?: number;
  budget?: number;
  mild?: boolean;
  drink?: boolean;
  side?: boolean;
  round?: number;
  child?: boolean;
};
export function parseNeeds(text: string, old: Needs = {}): Needs {
  const needs = { ...old };
  const digits = "零一二三四五六七八九";
  const q = text
    .normalize("NFKC")
    .replace(/两/g, "二")
    .replace(/[零一二三四五六七八九十百]+/g, (word) => {
      let n = 0,
        last = 0;
      for (const c of word)
        if (c === "十" || c === "百") {
          n += (last || 1) * (c === "十" ? 10 : 100);
          last = 0;
        } else last = digits.indexOf(c);
      return String(n + last);
    });
  const number = q.match(/(\d+)\s*(?:个)?(?:人|位|口)/);
  const price = q.match(
    /(?:预算|不超过|换成|改到|改成|控制在)\s*(\d+(?:\.\d{1,2})?)(?![\d个位人])|([\d.]+)\s*(?:块|元|以内)/,
  );
  if (number) needs.count = Number(number[1]);
  if (price) {
    const [yuan, fen = ""] = (price[1] || price[2]).split(".");
    needs.budget = Number(yuan) * 100 + Number(fen.padEnd(2, "0"));
  }
  if (/小孩|小朋友|孩子/.test(q)) needs.child = true;
  if (/不.{0,3}辣|免辣|清淡/.test(q)) needs.mild = true;
  else if (/能吃辣|可以辣/.test(q)) needs.mild = false;
  if (/饮品|喝的|饮料/.test(q))
    needs.drink = !/(不要|去掉|不用|不加|不喝).{0,2}(饮品|饮料|喝的)/.test(q);
  if (/小菜|配菜/.test(q))
    needs.side = !/(不要|去掉|不用|不加).{0,2}(小菜|配菜)/.test(q);
  if (/换1|再来|换个/.test(q)) needs.round = (needs.round ?? 0) + 1;
  if (/套餐|搭配|几个人/.test(q)) needs.count ??= 1;
  return needs;
}
export function combo(needs: Needs, menu: Dish[]) {
  const n = needs.count ?? 1,
    cap = needs.budget ?? n * 2500,
    bag: Record<string, number> = {};
  const error = (text: string) => ({ bag: {}, text });
  if (n < 1 || n > 20 || !Number.isSafeInteger(cap) || cap < 0)
    return error("请填写 1 至 20 人和有效预算");
  const pool = menu.filter(
    (d) =>
      !d.soldOut &&
      (!needs.mild || !/辣/.test(d.description.replace(/不辣/g, ""))),
  );
  function category(name: string) {
    return pool
      .filter((d) => d.category === name)
      .sort((a, b) => a.priceCents - b.priceCents);
  }
  const noodles = category("面食"),
    drinks = category("饮品"),
    sides = category("小菜");
  if (!noodles.length) return error("当前没有匹配的主食，请调整口味");
  if ((needs.drink && !drinks.length) || (needs.side && !sides.length))
    return error("所需搭配已售罄，请尝试去掉饮品或小菜");
  const picks: Dish[] = [];
  let left = cap;
  function add(d: Dish) {
    bag[d.id] = (bag[d.id] || 0) + 1;
    picks.push(d);
    left -= d.priceCents;
  }
  if (needs.side) add(sides[0]);
  if (needs.drink) add(drinks[0]);
  const mild =
    noodles.find((d) => /不辣/.test(d.description)) ||
    noodles.find((d) => /番茄/.test(d.name));
  if (needs.child && !mild)
    return error("缺少适合儿童口味的主食，请向店员确认");
  if (needs.child && mild) add(mild);
  const min = noodles[0].priceCents;
  const remaining = n - picks.filter((d) => d.category === "面食").length;
  if (min * remaining > left)
    return error(
      n +
        " 人按每人一碗，当前搭配至少需要 " +
        money(cap - left + remaining * min) +
        "。请调整预算或搭配。",
    );
  const priority = menu
    .filter((d) => noodles.includes(d))
    .sort((a, b) => (bag[a.id] || 0) - (bag[b.id] || 0));
  for (let i = remaining; i > 0; i--) {
    const sorted = [
      ...priority.slice((needs.round || 0) % priority.length),
      ...priority.slice(0, (needs.round || 0) % priority.length),
    ].sort((a, b) => (bag[a.id] || 0) - (bag[b.id] || 0));
    add(sorted.find((d) => d.priceCents <= left - (i - 1) * min)!);
  }
  for (const [allow, list] of [
    [needs.side, sides],
    [needs.drink, drinks],
  ] as const)
    if (allow === undefined && list.length && left >= list[0].priceCents) {
      const fits = list.filter((d) => d.priceCents <= left);
      add(fits[(needs.round || 0) % fits.length]);
    }
  return {
    bag,
    text:
      n +
      " 人 · " +
      (needs.mild ? "避开辣味标注 · " : "") +
      (needs.budget === undefined ? "参考预算 " : "预算 ") +
      money(cap) +
      "\n" +
      pool
        .filter((d) => bag[d.id])
        .map((d) => d.name + " × " + bag[d.id])
        .join("、") +
      "\n合计 " +
      money(cap - left) +
      "，余 " +
      money(left) +
      (needs.child ? "。儿童口味和过敏原请向店员确认。" : ""),
  };
}
