import { CalendarRange, LayoutDashboard, MapPinned, Package, ShoppingBasket, Trophy, UserRoundX, UsersRound } from "lucide-react";
import type { LucideIcon } from "lucide-react";

// one line icon per page, matched to what the page shows
export const PAGE_ICONS: Record<string, LucideIcon> = {
  overview: LayoutDashboard,   // KPI overview
  spotlight: Package,          // 3D product pack
  products: Trophy,            // ABC ranking of products
  customers: UsersRound,       // customers
  regions: MapPinned,          // regions on the map vs targets
  risk: UserRoundX,            // customers who stopped buying
  forecast: CalendarRange,     // forecast + Ramadan calendar
  crosssell: ShoppingBasket,   // bought together in one basket
};
