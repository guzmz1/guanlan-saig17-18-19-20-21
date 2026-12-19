import StoreShell from "@/界面组件/门店框架";
import Pos from "@/界面组件/扫码点单";
import Ledger from "@/界面组件/记账备料";
import Loyalty from "@/界面组件/熟客会员";
import Reviews from "@/界面组件/评价回复";
export default function Page() {
  return <StoreShell modules={[Pos, Ledger, Loyalty, Reviews]} />;
}
