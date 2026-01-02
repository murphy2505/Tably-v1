import type { LucideIcon } from "lucide-react";
import { ShoppingCart, ClipboardList, Monitor, CalendarCheck, BarChart3, Settings, Package, Gift, Utensils, Tags, Layers, Wallet, Sliders, UserCircle, Wrench, Users, Phone, Globe } from "lucide-react";

export type NavItem = {
  path: string;
  label: string;
  icon: LucideIcon;
  children?: NavItem[];
};

// Left navigation — placeholders for Tably v1 modules (no role gating yet)
export const NAV: NavItem[] = [
  { path: "/pos", label: "POS", icon: ShoppingCart },
  { path: "/tickets", label: "Bestellingen", icon: ClipboardList },
  { path: "/planning", label: "Planning", icon: CalendarCheck },
  { path: "/tables", label: "Tafels", icon: ClipboardList },
  { path: "/customers", label: "Klanten", icon: UserCircle },
  { path: "/kds", label: "KDS", icon: Monitor },
  {
    path: "/assortiment",
    label: "Assortiment",
    icon: Package,
    children: [
      { path: "/assortiment/menus", label: "Menukaarten", icon: ClipboardList },
      { path: "/assortiment/products", label: "Producten", icon: Utensils },
      { path: "/assortiment/categories", label: "Categorieën", icon: Tags },
      { path: "/assortiment/revenue-groups", label: "Omzetgroepen", icon: Wallet },
      { path: "/assortiment/courses", label: "Gangen", icon: Layers },
      { path: "/assortiment/modifiers", label: "Modifiers", icon: Sliders },
    ],
  },
  {
    path: "/loyalty",
    label: "Loyalty",
    icon: Gift,
    children: [
      { path: "/loyalty/spaarkaarten", label: "Spaarkaarten", icon: Gift },
      { path: "/loyalty/kadokaarten", label: "Kadokaarten", icon: Gift },
      { path: "/loyalty/wallet", label: "Wallet kaarten", icon: Wallet },
      { path: "/loyalty/marketing", label: "Marketing", icon: BarChart3 },
    ],
  },
  { path: "/day-journal", label: "Dagjournaal", icon: CalendarCheck },
  { path: "/reports", label: "Rapportages", icon: BarChart3 },
  // Backoffice products nav removed; use Assortiment only
  {
    path: "/settings",
    label: "Instellingen",
    icon: Settings,
    children: [
      { path: "/settings/sumup", label: "SumUp", icon: Wallet },
      { path: "/settings/personnel", label: "Personeel", icon: Users },
      { path: "/settings/hardware", label: "Hardware", icon: Wrench },
      { path: "/settings/opening-hours", label: "Openingstijden", icon: CalendarCheck },
      { path: "/settings/callerid", label: "Caller ID", icon: Phone },
    ],
  },
  {
    path: "/backoffice/webshop",
    label: "Webshop",
    icon: Globe,
    children: [
      { path: "/backoffice/webshop", label: "Overzicht", icon: Monitor },
      { path: "/backoffice/webshop/settings", label: "Instellingen", icon: Settings },
      { path: "/backoffice/webshop/menus", label: "Menukaarten", icon: ClipboardList },
      { path: "/backoffice/webshop/theme", label: "Thema/Branding", icon: Sliders },
    ],
  },
];

// No role filtering for now; keep API for future extension
export function filterByRole(items: NavItem[]): NavItem[] {
  return items;
}
