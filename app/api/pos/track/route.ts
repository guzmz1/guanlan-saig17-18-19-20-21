import { read } from "@/核心业务/数据存储";
import { createHash } from "node:crypto";
export async function POST(req: Request) {
  const data = await req.json().catch(() => null);
  if (typeof data?.token !== "string" || !/^[a-f0-9]{32}$/.test(data.token))
    return Response.json(null, { status: 400 });
  const hash = createHash("sha256").update(data.token).digest("hex");
  const o = read().orders.find((x) => x.trackingHash === hash);
  return Response.json(
    o ? { id: o.id, status: o.status, amountCents: o.amountCents } : null,
    { headers: { "Cache-Control": "no-store" } },
  );
}
