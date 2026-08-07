'use client';

import { IconBrandInstagram, IconBuildingCommunity, IconBuildingStore, IconCalendarPlus, IconDashboard, IconMessageDots, IconNotification, IconPlaneDeparture, IconRobot, IconSpider, IconUser, IconUsers, IconWorldWww } from "@tabler/icons-react";
import { Role } from "../auth/auth.constants.roles";

export interface RouteItem {
  href: string;
  label: string;
  icon?: React.ReactNode;
  roles: Role[] | false;
}

export interface RouteGroup {
  label: string;
  routes: RouteItem[];
}

export const RouteItems = {
  users: {
    href: "/dashboard/users",
    label: "کاربران",
    roles: [Role.ADMIN],
    icon: <IconUsers className="size-5" />
  },
  notifications: {
    href: "/dashboard/notifications",
    label: "اعلان ها",
    roles: false as const,
    icon: <IconNotification className="size-5" />
  },
  profile: {
    href: "/dashboard/profile",
    label: "حساب کاربری",
    roles: false as const,
    icon: <IconUser className="size-5" />
  },
  dashboard: {
    href: "/dashboard",
    label: "پیشخوان",
    roles: false as const,
    icon: <IconDashboard className="size-5" />
  },
  agency: {
    href: "/dashboard/agency",
    label: "مشخصات آژانس",
    roles: false as const,
    icon: <IconBuildingStore className="size-5" />
  },
  instagram: {
    href: "/dashboard/instagram",
    label: "حساب اینستاگرام",
    roles: false as const,
    icon: <IconBrandInstagram className="size-5" />
  },
  website: {
    href: "/dashboard/website",
    label: "وب‌سایت آژانس",
    roles: false as const,
    icon: <IconWorldWww className="size-5" />
  },
  planner: {
    href: "/dashboard/planner",
    label: "تقویم انتشار",
    roles: false as const,
    icon: <IconCalendarPlus className="size-5" />
  },
  agencies: {
    href: "/dashboard/agencies",
    label: "بررسی آژانس‌ها",
    roles: [Role.ADMIN],
    icon: <IconBuildingCommunity className="size-5" />
  },
  crawler: {
    href: "/dashboard/crawler",
    label: "مدیریت مرورگرها",
    roles: [Role.ADMIN],
    icon: <IconSpider className="size-5" />
  },
  tours: {
    href: "/dashboard/tours",
    label: "تورها",
    roles: [Role.ADMIN],
    icon: <IconPlaneDeparture className="size-5" />
  },
  // Internal tooling, not agency features — admin-only since E4-1, so an agency
  // isn't offered screens that have nothing to do with their Instagram.
  aiChat: {
    href: "/dashboard/ai-chat",
    label: "چت AI",
    roles: [Role.ADMIN],
    icon: <IconMessageDots className="size-5" />
  },
  aiTasks: {
    href: "/dashboard/ai-tasks",
    label: "وظایف AI",
    roles: [Role.ADMIN],
    icon: <IconRobot className="size-5" />
  },
};

/**
 * Sidebar groups, rendered in order with a divider between them. Empty groups
 * (every route filtered out by role) disappear, so an agency account sees only
 * its own product surface.
 */
export const routeGroups: RouteGroup[] = [
  {
    label: "آژانس شما",
    routes: [
      RouteItems.dashboard,
      RouteItems.agency,
      RouteItems.instagram,
      RouteItems.planner,
      RouteItems.website,
    ]
  },
  {
    label: "مدیریت",
    routes: [
      RouteItems.agencies,
      RouteItems.tours,
      RouteItems.crawler,
      RouteItems.users,
      RouteItems.aiChat,
      RouteItems.aiTasks,
    ]
  },
  {
    label: "حساب",
    routes: [
      RouteItems.profile,
      RouteItems.notifications,
    ]
  }
];
