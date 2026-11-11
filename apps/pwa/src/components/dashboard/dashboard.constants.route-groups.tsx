'use client';

import { IconAddressBook, IconBuildingCommunity, IconBuildingStore, IconBulb, IconChartBar, IconCalendarPlus, IconDashboard, IconInbox, IconMessages, IconNotification, IconPlaneDeparture, IconRouter, IconSparkles, IconSpider, IconUser, IconUsers } from "@tabler/icons-react";
import { Role } from "../auth/auth.constants.roles";

/**
 * Label keys are derived from the default catalog, so a route pointing at a
 * message that does not exist fails `pnpm lint` instead of rendering blank.
 */
type Catalog = typeof import('@/messages/fa.json');
export type RouteLabelKey = keyof Catalog['dashboard']['routes'];
export type GroupLabelKey = keyof Catalog['dashboard']['groups'];

export interface RouteItem {
  href: string;
  /** Key under the `dashboard.routes` namespace — resolved by the consumer. */
  labelKey: RouteLabelKey;
  icon?: React.ReactNode;
  roles: Role[] | false;
}

export interface RouteGroup {
  /** Key under the `dashboard.groups` namespace. */
  labelKey: GroupLabelKey;
  routes: RouteItem[];
}

export const RouteItems = {
  users: {
    href: "/dashboard/users",
    labelKey: "users",
    roles: [Role.ADMIN],
    icon: <IconUsers className="size-5" />
  },
  notifications: {
    href: "/dashboard/notifications",
    labelKey: "notifications",
    roles: false as const,
    icon: <IconNotification className="size-5" />
  },
  profile: {
    href: "/dashboard/profile",
    labelKey: "profile",
    roles: false as const,
    icon: <IconUser className="size-5" />
  },
  dashboard: {
    href: "/dashboard",
    labelKey: "dashboard",
    roles: false as const,
    icon: <IconDashboard className="size-5" />
  },
  /**
   * One entry for the agency's three setup surfaces (E4-11) — identity,
   * Instagram, website. They were three sidebar rows sitting at the same level
   * as the screens an agency works in daily, with the website one separated
   * from its siblings by two unrelated items. The tab strip inside
   * `/dashboard/agency` carries the split now.
   */
  agency: {
    href: "/dashboard/agency",
    labelKey: "agency",
    roles: false as const,
    icon: <IconBuildingStore className="size-5" />
  },
  myTours: {
    href: "/dashboard/my-tours",
    labelKey: "myTours",
    roles: false as const,
    icon: <IconPlaneDeparture className="size-5" />
  },
  /**
   * The lead workspace — available without Instagram, because a lead is
   * whatever staff record from any source (docs/engine/e2-engagement-agent.md
   * §2026-10 learning phase).
   */
  leads: {
    href: "/dashboard/leads",
    labelKey: "leads",
    roles: false as const,
    icon: <IconAddressBook className="size-5" />
  },
  planner: {
    href: "/dashboard/planner",
    labelKey: "planner",
    roles: false as const,
    icon: <IconCalendarPlus className="size-5" />
  },
  inbox: {
    href: "/dashboard/inbox",
    labelKey: "inbox",
    roles: false as const,
    icon: <IconMessages className="size-5" />
  },
  /**
   * Where an agency says which future Instagram capability it needs — a quiet
   * entry at the end of its group, never a setup step and never in the bottom
   * bar (docs/engine/e4-agency-shell.md §Agency feature-demand evidence).
   */
  futureFeatures: {
    href: "/dashboard/features/instagram",
    labelKey: "futureFeatures",
    roles: false as const,
    icon: <IconSparkles className="size-5" />
  },
  agencies: {
    href: "/dashboard/agencies",
    labelKey: "agencies",
    roles: [Role.ADMIN],
    icon: <IconBuildingCommunity className="size-5" />
  },
  inquiries: {
    href: "/dashboard/inquiries",
    labelKey: "inquiries",
    roles: [Role.ADMIN],
    icon: <IconInbox className="size-5" />
  },
  /**
   * The platform's lead-handling learning report: structural counts across
   * agencies, never a person, message or note.
   */
  leadLearning: {
    href: "/dashboard/lead-learning",
    labelKey: "leadLearning",
    roles: [Role.ADMIN],
    icon: <IconChartBar className="size-5" />
  },
  /** Platform follow-up on those requests, and the current demand snapshot. */
  featureInterests: {
    href: "/dashboard/feature-interests",
    labelKey: "featureInterests",
    roles: [Role.ADMIN],
    icon: <IconBulb className="size-5" />
  },
  crawler: {
    href: "/dashboard/crawler",
    labelKey: "crawler",
    roles: [Role.ADMIN],
    icon: <IconSpider className="size-5" />
  },
  /**
   * Platform infrastructure, not an agency surface: the outbound proxy pool
   * every Instagram and Telegram call leaves through. It sits beside the
   * crawler because both are operational plumbing an administrator watches.
   */
  proxies: {
    href: "/dashboard/proxies",
    labelKey: "proxies",
    roles: [Role.ADMIN],
    icon: <IconRouter className="size-5" />
  },
  tours: {
    href: "/dashboard/tours",
    labelKey: "tours",
    roles: [Role.ADMIN],
    icon: <IconPlaneDeparture className="size-5" />
  },
  // The admin-only AI chat and AI tasks entries lived here. Both screens are
  // parked for this phase along with their API, so the rows are removed rather
  // than pointing at routes that no longer exist.
} satisfies Record<string, RouteItem>;

/**
 * What the phone's bottom bar offers, per platform role.
 *
 * Five is the whole budget — a sixth item stops being a thumb target — so these
 * are priorities, not a menu: the destinations each role opens most days, in the
 * order they are worked in. They are built from `RouteItems` rather than
 * restated, so an href, a label or a role rule still has exactly one home.
 *
 * Notifications is deliberately absent from both. The navbar already exposes it
 * on every screen, and repeating a destination would spend one of five stable
 * slots without adding a route. Everything not listed here stays one press away
 * in the drawer, which remains the complete navigation.
 */
export const BOTTOM_NAV_LIMIT = 5;

export const bottomNavRoutes = {
  /** An agency's own working surface. */
  agency: [
    RouteItems.dashboard,
    RouteItems.leads,
    RouteItems.myTours,
    RouteItems.planner,
    RouteItems.inbox,
    RouteItems.agency,
  ],
  /** The review queues an administrator lives in. */
  admin: [
    RouteItems.dashboard,
    RouteItems.agencies,
    RouteItems.inquiries,
    RouteItems.users,
    RouteItems.profile,
  ],
} satisfies Record<string, RouteItem[]>;

/**
 * Sidebar groups, rendered in order with a divider between them. Empty groups
 * (every route filtered out by role) disappear, so an agency account sees only
 * its own product surface.
 */
export const routeGroups: RouteGroup[] = [
  {
    labelKey: "yourAgency",
    routes: [
      RouteItems.dashboard,
      RouteItems.agency,
      RouteItems.leads,
      RouteItems.myTours,
      RouteItems.planner,
      RouteItems.inbox,
      RouteItems.futureFeatures,
    ]
  },
  {
    labelKey: "administration",
    routes: [
      RouteItems.agencies,
      RouteItems.inquiries,
      RouteItems.leadLearning,
      RouteItems.featureInterests,
      RouteItems.tours,
      RouteItems.crawler,
      RouteItems.proxies,
      RouteItems.users,
    ]
  },
  {
    labelKey: "account",
    routes: [
      RouteItems.profile,
      RouteItems.notifications,
    ]
  }
];
