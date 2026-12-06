import {
  LayoutDashboard,
  Users,
  GraduationCap,
  Calendar,
  CreditCard,
  Banknote,
  Star,
  FileText,
  LifeBuoy,
  Settings,
} from "lucide-react";

import { isAdministrator } from "../../lib/staffRoles";

export const ADMIN_NAV_ITEMS = [
  {
    href: "/admin/dashboard",
    label: "Dashboard",
    description: "Platform health, user statistics & revenue metrics overview",
    icon: LayoutDashboard,
    shortcut: "G D",
    key: "dashboard",
  },
  {
    href: "/admin/mentors",
    label: "Mentors",
    description: "Review pending applications, credentials & manage mentor approvals",
    icon: GraduationCap,
    shortcut: "G M",
    key: "mentors",
  },
  {
    href: "/admin/users",
    label: "Users",
    description: "View and manage platform accounts",
    icon: Users,
    shortcut: "G U",
    key: "users",
  },
  {
    href: "/admin/bookings",
    label: "Bookings",
    description: "Monitor live 1:1 sessions, reschedule or override booking statuses",
    icon: Calendar,
    shortcut: "G B",
    key: "bookings",
  },
  {
    href: "/admin/payments",
    label: "Payments",
    description: "Track mentee transactions, platform commissions & order records",
    icon: CreditCard,
    shortcut: "G P",
    key: "payments",
  },
  {
    href: "/admin/payouts",
    label: "Payouts",
    description: "Process mentor withdrawal requests & track disbursement records",
    icon: Banknote,
    shortcut: "G O",
    key: "payouts",
  },
  {
    href: "/admin/reviews",
    label: "Reviews",
    description: "Audit mentee ratings, written feedback & testimonial moderation",
    icon: Star,
    shortcut: "G R",
    key: "reviews",
  },
  {
    href: "/admin/content",
    label: "Content",
    description: "Publish blog articles, curate FAQs & manage homepage testimonials",
    icon: FileText,
    shortcut: "G C",
    key: "content",
  },
  {
    href: "/admin/support",
    label: "Support",
    description: "Respond to user tickets & track resolution status",
    icon: LifeBuoy,
    shortcut: "G S",
    key: "support",
  },
  {
    href: "/admin/settings",
    label: "Settings",
    icon: Settings,
    key: "settings",
  },
];

export const normalizeAdminPath = (path) => {
  if (!path) {
    return "/admin";
  }

  const normalized = path.endsWith("/") ? path.slice(0, -1) : path;
  return normalized || "/admin";
};

export function adminNavItems(role) {
  if (role === "SUPPORT") return ADMIN_NAV_ITEMS.filter((item) => item.key === "support");
  if (isAdministrator(role)) {
    return ADMIN_NAV_ITEMS.filter((item) => item.key !== "settings" || role === "SUPER_ADMIN");
  }
  return [];
}
