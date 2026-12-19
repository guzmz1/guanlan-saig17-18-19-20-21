import type { DB, Review } from "./类型定义";
import { seed } from "./初始数据";

type Tone = NonNullable<Review["expected"]>;
type Topic = [string, Tone, RegExp, string];
// Only these phrases can leave the editor. Negative issues take precedence.
const topics: Topic[] = [
  [
    "餐品异常",
    "差评",
    /异物|变质|不新鲜|发霉|头发|吃坏|馊了/,
    "很抱歉让您担心，请暂停食用并通过原订单申请售后。我们会留查同批食材并复核备餐记录。",
  ],
  [
    "漏送错送",
    "差评",
    /少送|漏送|送错|漏了.{0,3}份|没收到|少了|漏放|漏给|少给|没给/,
    "抱歉让您收到的餐品与订单不符。请在订单内联系小店核对补送或退款，我们会复查打包清单。",
  ],
  [
    "包装破损",
    "差评",
    /破了|漏洒|漏汤|漏汁|洒了|撒了|压扁|破损|漏了|渗漏|封签打开/,
    "餐品没能完整送到，很抱歉。请从原订单联系小店处理，我们会检查封口和打包时的摆放。",
  ],
  [
    "面条结团",
    "差评",
    /坨了|糊了|粘成|黏成|成坨|结团/,
    "面条粘在一起，影响口感了，真抱歉。我们会调整捞面时间，检查酱料分装，减少等餐时长。",
  ],
  [
    "餐品变凉",
    "差评",
    /凉了|冷了|不热|冰凉|凉透/,
    "送到手温度没达到预期，抱歉。我们会核对出餐交接的时间，检查保温和冷热分袋。",
  ],
  [
    "配送延迟",
    "差评",
    /送晚|等了半天|迟了|太慢|很慢|超时|迟到|好久|等了.{0,3}小时|晚到|送了.{0,3}小时/,
    "让您久等了，真抱歉。我们会比对出餐和取餐时间，调整高峰时段的备餐预估。",
  ],
  [
    "口味偏咸",
    "差评",
    /咸了|太咸|齁咸|偏咸|很咸|咸得/,
    "味道偏咸，没能让您吃得舒心，很抱歉。后厨会重新核对每份盐和酱料用量。",
  ],
  [
    "份量不足",
    "差评",
    /[份分]量.{0,2}(少|小|不足)|没吃饱/,
    "让您觉得份量不够，实在抱歉。我们会复核出餐称量，把菜单上的份量说明写清楚。",
  ],
  [
    "辛辣不符",
    "差评",
    /太辣|辣得|说了不要辣|不要辣却|辣到/,
    "辣度没能合您的要求，很抱歉。我们会核对备注，把辣料分装，出餐前再确认一次。",
  ],
  [
    "油重偏腻",
    "差评",
    /太油|油腻|太腻|油太多/,
    "谢谢您提醒油量问题。我们会复核每份酱料的用量，出锅前撇去多余浮油。",
  ],
  [
    "配菜遗漏",
    "差评",
    /忘放|少放|没放|没有给|忘了放/,
    "配菜没有按约配齐，很抱歉。请在原订单联系我们核对，封袋前我们会再查一遍配料。",
  ],
  [
    "用餐不满",
    "差评",
    /不太满意|不太好吃|不好喝|不满意|不喜欢|不好吃|失望|差评|很差|太差|难吃|难喝|糟糕|再也不|不会再|不推荐|一星/,
    "这次用餐没让您满意，真抱歉。方便的话请通过订单页告诉我们具体是哪个环节，我们会逐项核对。",
  ],
  [
    "口味平常",
    "中评",
    /一般|普通|尚可|还行|凑合|中规中矩|中评|三颗星/,
    "谢谢您直说感受。若愿意，也欢迎告诉我们口味或份量上还有哪些地方可以调整。",
  ],
  [
    "包装妥当",
    "好评",
    /严实|封签完整|细心|干净|没洒|包装好|包装不错/,
    "听您说包装妥当，我们放心了。出餐前会继续逐份检查封口和分装。",
  ],
  [
    "份量充足",
    "好评",
    /[份分]量.{0,2}足|吃饱|量大/,
    "很高兴这份餐让您吃得满足，我们会继续按份称量。",
  ],
  [
    "口味满意",
    "好评",
    /很赞|还点|喜欢|好吃|好喝|好评|美味|不错|满意|赞|五星|鲜香|味道好|推荐/,
    "谢谢您喜欢这份味道，后厨听到也会很开心！",
  ],
  [
    "送达顺利",
    "好评",
    /准时|很快|送得快|提前送到|速度快/,
    "能赶上您的饭点真好。我们会继续留意备餐与取餐的衔接。",
  ],
];
export function reviewTags(text: string) {
  const clean = text
    .normalize("NFKC")
    .replace(/\s/g, "")
    .replace(
      /没有漏送|没送错|没少送|一点也不辣|不油腻|没有凉掉|没有异物|不算太辣|没有坨了/g,
      "",
    )
    .replace(/没[有]?(?:漏洒|洒了|破损|漏汤|超时|迟到)|不咸|不难吃/g, "");
  return topics
    .filter(([, , re]) => re.test(clean))
    .map(([tag]) => tag)
    .slice(0, 2);
}
const marker = "，反馈摘要 · ";
function matched(text: string) {
  const tags = text.includes(marker)
    ? text.split(marker)[1].split("、")
    : reviewTags(text);
  return topics.filter(([tag]) => tags.includes(tag));
}
export function classify(text: string): Tone {
  return matched(text)[0]?.[1] ?? "中评";
}
const replies: [RegExp, string][] = [
  [
    /送晚/,
    "晚到了半小时，耽误您用餐了，真抱歉。我们会核对出餐和取餐时间，调整高峰时段的备餐预估。",
  ],
  [
    /漏洒/,
    "袋子破了还漏洒，给您添麻烦了。请在订单内申请售后，我们会复查封口和提袋承重。",
  ],
  [
    /压扁/,
    "餐盒被压扁了，很抱歉影响用餐。我们会在装袋时加上硬托，重物分袋放置。",
  ],
  [
    /少送/,
    "少送了一份，实在抱歉。请通过订单页面联系我们核对补送或退款，打包时我们也会逐项勾单。",
  ],
  [
    /破损/,
    "封签破损让您担心了，很抱歉。请先暂停食用，通过订单售后联系我们处理，我们会复查交接环节。",
  ],
  [
    /一般/,
    "谢谢您肯定配送速度。口味没能让您满意，我们会复核调味比例，也欢迎告诉我们您偏好的浓淡。",
  ],
  [
    /等了/,
    "谢谢您耐心等候。我们会梳理打包顺序，尽量缩短出餐到取餐之间的等待。",
  ],
  [
    /普通/,
    "能准时送达我们很高兴。分量方面，我们会检查出餐称量，把份量说明写得更清楚。",
  ],
  [
    /尚可/,
    "谢谢您提醒外袋有褶皱。我们会调整摆放，给封口留足空间，也会再检查调味。",
  ],
  [/严实/, "听到餐品稳稳送到、没有洒出来，我们就放心了。谢谢您留意到包装！"],
  [
    /封签完整/,
    "送得快、封签也完好，感谢您的反馈。出餐时我们会继续逐袋检查封签。",
  ],
  [/细心/, "分装是为了让各样食物保留自己的味道，很高兴正合您的口味！"],
  [/份量足/, "很高兴这份餐让您吃得满足，还能提前送到。谢谢您分享用餐感受！"],
  [/很赞/, "能赶上您的饭点，味道也合意，后厨听了会很开心。谢谢您！"],
  [
    /还点/,
    "谢谢您留意餐盒的清洁。我们会继续检查好每份包装，期待下次再为您做餐。",
  ],
  [/喜欢/, "很开心餐品很快送到，一家人都喜欢。谢谢您把这份心意带给小店！"],
];
const dishes = seed().menu.map((d) => d.name);
dishes.push("本次餐品");
function formatTopic(dish: string, topic: Topic, secondary?: Topic) {
  return (
    dish +
    " · " +
    topic[3] +
    (secondary?.[1] === "差评"
      ? " 关于您提到的“" + secondary[0] + "”，我们也会一并核查。"
      : "")
  );
}
const notes: Record<string, string> = {
  鱼籽炸酱面: "鱼籽和肉酱的配比，我们会按份核对。",
  三鲜鱼籽面: "虾仁、香菇和鱼籽的搭配，我们会继续把关。",
  炸酱拌面: "肉酱的份量和咸淡，我们会在出餐前核对。",
  热干面: "我们会留意芝麻酱的稠度，让面更容易拌开。",
  牛肉汤面: "我们会留意牛肉厚薄和汤底浓淡。",
  番茄鸡蛋面: "番茄的酸甜度，我们会在备餐时试味。",
  卤蛋: "我们会核对每批卤蛋的浸泡时间。",
  拍黄瓜: "蒜醋汁的比例和黄瓜的脆度，我们都会留意。",
  香干拌藕丁: "我们会留意藕丁的脆度和调味。",
  卤牛肉: "我们会继续留意牛腱切片的厚薄。",
  老武汉酸梅汤: "我们会留意乌梅和山楂的酸甜平衡。",
  桂花豆浆: "我们会留意桂花香气和豆浆的甜度。",
};
function flavor(dish: string, line: string) {
  return "关于" + dish + "，" + line + (notes[dish] || "");
}
const approved = new Set(
  dishes.flatMap((d) => replies.map(([, line]) => "关于" + d + "，" + line)),
);
for (const dish of dishes)
  for (const t of topics) {
    approved.add(formatTopic(dish, t));
    for (const other of topics)
      if (other[1] === "差评") approved.add(formatTopic(dish, t, other));
  }
for (const dish of dishes)
  for (const [, line] of replies) approved.add(flavor(dish, line));
export function safeReply(reply: string) {
  return approved.has(reply);
}
function compose(r: Review) {
  if (r.text.includes(marker)) {
    const [topic, secondary] = matched(r.text);
    if (!topic || !dishes.includes(r.dish)) throw Error("请核对反馈摘要");
    return formatTopic(r.dish, topic, secondary);
  }
  const line = replies.find(([pattern]) => pattern.test(r.text));
  if (!line) throw Error("请人工核对评价内容");
  const text = "关于" + r.dish + "，" + line[1];
  if (!safeReply(text)) throw Error("隐私检查未通过");
  if (r.reply !== text && /很赞|喜欢|口味一般|口味合适/.test(r.text))
    return flavor(r.dish, line[1]);
  return text;
}
export function reviews(
  db: DB,
  b: {
    action: string;
    id?: string;
    reply?: string;
    dishId?: string;
    tags?: string[];
  },
) {
  if (b.action === "import") {
    const d = db.menu.find((d) => d.id === b.dishId);
    const tags = b.tags;
    if (
      !d ||
      Object.keys(b).some((k) => !["action", "dishId", "tags"].includes(k)) ||
      !Array.isArray(tags) ||
      !tags.length ||
      tags.length > 2
    )
      throw Error("请核对菜品和摘要");
    const clean = topics.filter(([t]) => tags.includes(t)).map(([t]) => t);
    if (clean.length !== tags.length) throw Error("请仅使用系统识别的标签");
    const dish = dishes.includes(d.name) ? d.name : "本次餐品";
    const text = dish + marker + clean.join("、");
    db.reviews.unshift({
      id: "I" + crypto.randomUUID().slice(0, 12),
      dish,
      text,
      status: "NEW",
      reply: "",
    });
    return classify(text) + "已读入，仅保存反馈摘要";
  }
  const r = db.reviews.find((x) => x.id === b.id);
  if (!r) throw Error("评价不存在");
  if (Object.keys(b).some((k) => k !== "id" && k !== "action"))
    throw Error("隐私保护禁止插入额外内容");
  if (b.action === "draft" && r.status === "NEW") {
    r.reply = compose(r);
    r.status = "DRAFT";
    return "草稿已生成，请店主核对";
  }
  if (b.action === "confirm" && r.status === "DRAFT") {
    if (!safeReply(r.reply) || r.reply !== compose(r))
      throw Error("隐私检查未通过");
    r.status = "CONFIRMED_SENT";
    return "店主已确认 · 本地模拟发出";
  }
  throw Error("当前状态不支持该操作");
}
