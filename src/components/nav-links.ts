import { LayoutDashboard, BarChart3, Palette, ShoppingBag, Settings } from "lucide-react";

// En enda lista för både toppnaven (desktop/hamburgare) och bottenmenyn på
// mobil — så att de aldrig glider isär. `labelKey` slås upp mot i18n-trädet
// vid render; namnen får inte vara hårdkodade här.
export const navLinks = [
  {
    labelKey: "nav.dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    exact: true,
  },
  {
    labelKey: "nav.themes",
    href: "/profile/themes",
    icon: Palette,
    exact: false,
  },
  {
    labelKey: "nav.analytics",
    href: "/dashboard/analytics",
    icon: BarChart3,
    exact: false,
  },
  {
    labelKey: "nav.shop",
    href: "/order",
    icon: ShoppingBag,
    exact: true,
  },
  {
    labelKey: "nav.settings",
    href: "/profile/settings",
    icon: Settings,
    exact: false,
  },
] as const;

export function isNavLinkActive(pathname: string, href: string, exact: boolean): boolean {
  if (exact) return pathname === href;
  return pathname.startsWith(href);
}

/**
 * Inloggade verktygsvyer där mobilen får bottenmenyn i stället för
 * hamburgaren. /order ingår eftersom Shop är en av flikarna — annars skulle
 * menyn försvinna när man trycker på den.
 */
export function isAppAreaPath(pathname: string): boolean {
  return (
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/profile") ||
    pathname.startsWith("/order")
  );
}
