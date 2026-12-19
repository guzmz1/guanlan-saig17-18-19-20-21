import { endpoint } from "@/核心业务/数据存储";
import { pos } from "@/核心业务/点单引擎";
export const POST = endpoint(pos, ["order"]);
