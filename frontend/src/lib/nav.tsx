import type { ReactNode } from "react";
import type { UserRole } from "../types";
import {
  IconBell, IconCalendar, IconCalendarDays, IconChart, IconChat, IconClock, IconFile, IconFolder, IconGrid, IconHome,
  IconLaptop, IconLayers, IconLock, IconMegaphone, IconSettings, IconSliders, IconSparkles, IconTrending, IconUser,
  IconUsers, IconVideo, IconWallet, IconWrench,
} from "../components/Icons";

export interface NavItem { to: string; label: string; icon: ReactNode; keywords?: string; admin?: boolean }
export interface NavGroup { id: string; label: string; items: NavItem[] }

/** The one source of truth for where things live: sidebar, mobile sheet, breadcrumbs and the command palette all read it. */
export const NAV: NavGroup[] = [
  { id: "home", label: "", items: [
    { to: "/dashboard", label: "Overview", icon: <IconHome />, keywords: "home dashboard today" },
  ] },
  { id: "time", label: "My time", items: [
    { to: "/attendance", label: "Attendance", icon: <IconClock />, keywords: "check in check out punch hours" },
    { to: "/leave", label: "Leave", icon: <IconCalendar />, keywords: "time off vacation holiday request balance" },
    { to: "/work-from-home", label: "Work from home", icon: <IconLaptop />, keywords: "wfh remote" },
    { to: "/calendar", label: "Calendar", icon: <IconCalendarDays />, keywords: "schedule birthdays" },
    { to: "/holidays", label: "Holidays", icon: <IconCalendarDays />, keywords: "public holiday list" },
  ] },
  { id: "collab", label: "Collaborate", items: [
    { to: "/meetings", label: "Meetings", icon: <IconVideo />, keywords: "video call room" },
    { to: "/projects", label: "Projects", icon: <IconFolder />, keywords: "tasks team" },
    { to: "/messages", label: "Messages", icon: <IconChat />, keywords: "chat dm" },
    { to: "/announcements", label: "Announcements", icon: <IconMegaphone />, keywords: "news notice" },
    { to: "/work", label: "Work hub", icon: <IconGrid />, keywords: "work items" },
    { to: "/ai", label: "MarcOn AI", icon: <IconSparkles />, keywords: "assistant ask chat ai" },
  ] },
  { id: "company", label: "Company", items: [
    { to: "/employees", label: "People", icon: <IconUsers />, keywords: "employees staff directory", admin: true },
    { to: "/reports", label: "Reports", icon: <IconChart />, keywords: "analytics export excel", admin: true },
    { to: "/corrections", label: "Corrections", icon: <IconWrench />, keywords: "regularization approve punch", admin: true },
    { to: "/payroll", label: "Payroll", icon: <IconWallet />, keywords: "salary payslip pay" },
    { to: "/documents", label: "Documents", icon: <IconFile />, keywords: "files vault" },
    { to: "/performance", label: "Performance", icon: <IconTrending />, keywords: "review goals" },
    { to: "/operations", label: "Operations", icon: <IconLayers />, keywords: "shifts overtime" },
    { to: "/admin", label: "Admin", icon: <IconSettings />, keywords: "settings organization departments", admin: true },
  ] },
];

/** Account pages live in the user menu rather than the main navigation. */
export const ACCOUNT: NavItem[] = [
  { to: "/profile", label: "My profile", icon: <IconUser />, keywords: "me account" },
  { to: "/preferences", label: "Preferences", icon: <IconSliders />, keywords: "theme appearance notifications whatsapp email" },
  { to: "/security", label: "Security", icon: <IconLock />, keywords: "password mfa two factor" },
  { to: "/updates", label: "Updates", icon: <IconBell />, keywords: "notifications inbox alerts" },
];

export const isAdmin = (role?: UserRole) => role === "CEO" || role === "HR";

export function visibleNav(role?: UserRole): NavGroup[] {
  const admin = isAdmin(role);
  return NAV.map((g) => ({ ...g, items: g.items.filter((i) => admin || !i.admin) })).filter((g) => g.items.length);
}

/** Group label + page label for the current path, used for the top bar breadcrumb. */
export function locate(pathname: string): { group: string; label: string } | null {
  for (const g of NAV) for (const i of g.items) if (pathname === i.to || pathname.startsWith(`${i.to}/`)) return { group: g.label, label: i.label };
  for (const i of ACCOUNT) if (pathname === i.to) return { group: "Account", label: i.label };
  if (pathname === "/payslip-studio") return { group: "Company", label: "Payslip studio" };
  return null;
}
