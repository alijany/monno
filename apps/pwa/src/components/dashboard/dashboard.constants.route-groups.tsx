'use client';

import { IconDashboard, IconMessageDots, IconNotification, IconPlaneDeparture, IconRobot, IconSpider, IconUser, IconUsers } from "@tabler/icons-react";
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
  aiChat: {
    href: "/dashboard/ai-chat",
    label: "چت AI",
    roles: false as const,
    icon: <IconMessageDots className="size-5" />
  },
  aiTasks: {
    href: "/dashboard/ai-tasks",
    label: "وظایف AI",
    roles: false as const,
    icon: <IconRobot className="size-5" />
  },
};

// Define routes with role requirements
export const routeGroups: RouteGroup[] = [
  {
    label: "پیشخوان",
    routes: [
      RouteItems.tours,
      RouteItems.crawler,
      RouteItems.users,
      RouteItems.profile,
      RouteItems.notifications,
      RouteItems.aiChat,
      RouteItems.aiTasks,
    ]
  }
];
