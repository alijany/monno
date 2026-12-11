'use client';

import { IconAddressBook, IconAffiliate, IconBed, IconBrowser, IconBuildingCommunity, IconBuildingStore, IconBulb, IconCash, IconChartBar, IconCalendarPlus, IconDashboard, IconInbox, IconMapPin, IconMapSearch, IconMessages, IconNotification, IconPlaneDeparture, IconReceipt, IconReceiptRefund, IconSparkles, IconSpider, IconTicket, IconTransfer, IconUser, IconUserCheck, IconUsers } from "@tabler/icons-react";
import { Role } from "../auth/auth.constants.roles";
import type { Workspace } from "./dashboard.utils.last-workspace";

/**
 * Label keys are derived from the default catalog, so a route pointing at a
 * message that does not exist fails `pnpm lint` instead of rendering blank.
 */
type Catalog = typeof import('@/messages/fa.json');
export type RouteLabelKey = keyof Catalog['dashboard']['routes'];

export interface RouteItem {
  href: string;
  /** Key under the `dashboard.routes` namespace — resolved by the consumer. */
  labelKey: RouteLabelKey;
  icon?: React.ReactNode;
  roles: Role[] | false;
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
  /** Travelers' bookings of this agency's tours: confirm or decline (E10-7). */
  bookings: {
    href: "/dashboard/bookings",
    labelKey: "bookings",
    roles: false as const,
    icon: <IconTicket className="size-5" />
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
  /** The GeoNames-backed city catalogue: editing and importing. */
  locations: {
    href: "/dashboard/locations",
    labelKey: "locations",
    roles: [Role.ADMIN],
    icon: <IconMapPin className="size-5" />
  },
  /** The shared hotel catalog: platform admins add and correct properties. */
  hotels: {
    href: "/dashboard/hotels",
    labelKey: "hotels",
    roles: [Role.ADMIN],
    icon: <IconBed className="size-5" />
  },
  tours: {
    href: "/dashboard/tours",
    labelKey: "tours",
    roles: [Role.ADMIN],
    icon: <IconPlaneDeparture className="size-5" />
  },
  /**
   * The partner's front door: the approved partner's home (link, earnings,
   * start guide), otherwise their application and its status (E10-1).
   * Partnership is not a role: the route asks for no platform role, and the
   * shell offers it to any account that owns a partner, as the API does
   * (`useWorkspace`). Labelled like the agency's front door, which it mirrors.
   */
  partner: {
    href: "/dashboard/partner",
    labelKey: "dashboard",
    roles: false as const,
    icon: <IconAffiliate className="size-5" />
  },
  /** The catalog of tours open to partners; approved partners only. */
  partnerTours: {
    href: "/dashboard/partner/tours",
    labelKey: "partnerTours",
    roles: false as const,
    icon: <IconMapSearch className="size-5" />
  },
  /** The tours on the storefront and its design; approved partners only. */
  storefront: {
    href: "/dashboard/partner/storefront",
    labelKey: "storefront",
    roles: false as const,
    icon: <IconBrowser className="size-5" />
  },
  /** Attributed bookings and their commission; approved partners only. */
  partnerSales: {
    href: "/dashboard/partner/sales",
    labelKey: "partnerSales",
    roles: false as const,
    icon: <IconCash className="size-5" />
  },
  /**
   * A signed-in traveler's own bookings. A public-shell page, linked from here
   * because every account can book.
   */
  myOrders: {
    href: "/orders",
    labelKey: "myOrders",
    roles: [Role.USER],
    icon: <IconReceipt className="size-5" />
  },
  /** The partner review queue. */
  partners: {
    href: "/dashboard/partners",
    labelKey: "partners",
    roles: [Role.ADMIN],
    icon: <IconUserCheck className="size-5" />
  },
  /** Manual refunds of paid bookings the agency did not confirm (brief 034). */
  refunds: {
    href: "/dashboard/refunds",
    labelKey: "refunds",
    roles: [Role.ADMIN],
    icon: <IconReceiptRefund className="size-5" />
  },
  payouts: {
    href: "/dashboard/payouts",
    labelKey: "payouts",
    roles: [Role.ADMIN],
    icon: <IconTransfer className="size-5" />
  },
  // The admin-only AI chat and AI tasks entries lived here. Both screens are
  // parked for this phase along with their API, so the rows are removed rather
  // than pointing at routes that no longer exist.
} satisfies Record<string, RouteItem>;

/**
 * What the phone's bottom bar offers, per workspace.
 *
 * Five is the whole budget — a sixth item stops being a thumb target — so these
 * are priorities, not a menu: the destinations each workspace opens most days,
 * in the order they are worked in. They are built from `RouteItems` rather than
 * restated, so an href, a label or a role rule still has exactly one home.
 *
 * Notifications is deliberately absent from all of them. The navbar already
 * exposes it on every screen, and repeating a destination would spend one of
 * five stable slots without adding a route. Everything not listed here stays one
 * press away in the drawer, which remains the complete navigation.
 */
export const BOTTOM_NAV_LIMIT = 5;

export const bottomNavRoutes: Record<Workspace | 'none', RouteItem[]> = {
  /**
   * An agency's own working surface. Bookings sits second: a booking waiting
   * on the agency has a deadline, and the bar carries its count. Without
   * Instagram the planner and inbox drop out and My agency keeps the fifth slot.
   */
  agency: [
    RouteItems.dashboard,
    RouteItems.bookings,
    RouteItems.leads,
    RouteItems.myTours,
    RouteItems.planner,
    RouteItems.inbox,
    RouteItems.agency,
  ],
  /**
   * The review queues an administrator lives in. No Overview: `/dashboard` is
   * the agency's front door and would switch the menu away from administration.
   */
  admin: [
    RouteItems.agencies,
    RouteItems.inquiries,
    RouteItems.users,
    RouteItems.profile,
  ],
  /**
   * A partner's four working pages, in the order of the job: find tours, put
   * them on the storefront, see what sold. Their own travel bookings stay one
   * press away in the drawer. Before approval only Overview and Profile show.
   */
  partner: [
    RouteItems.partner,
    RouteItems.partnerTours,
    RouteItems.storefront,
    RouteItems.partnerSales,
    RouteItems.profile,
  ],
  /** An account with no panel of its own, on a page every account has. */
  none: [
    RouteItems.myOrders,
    RouteItems.profile,
  ],
};

/**
 * The sidebar and drawer show the active workspace's routes, then
 * {@link accountRoutes}.
 */
export const workspaceRoutes: Record<Workspace, RouteItem[]> = {
  agency: [
    RouteItems.dashboard,
    RouteItems.agency,
    RouteItems.leads,
    RouteItems.bookings,
    RouteItems.myTours,
    RouteItems.planner,
    RouteItems.inbox,
    RouteItems.futureFeatures,
  ],
  partner: [
    RouteItems.partner,
    RouteItems.partnerTours,
    RouteItems.storefront,
    RouteItems.partnerSales,
  ],
  admin: [
    RouteItems.agencies,
    RouteItems.inquiries,
    RouteItems.partners,
    RouteItems.refunds,
    RouteItems.payouts,
    RouteItems.leadLearning,
    RouteItems.featureInterests,
    RouteItems.tours,
    RouteItems.locations,
    RouteItems.hotels,
    RouteItems.crawler,
    RouteItems.users,
  ],
};

export const accountRoutes: RouteItem[] = [
  RouteItems.myOrders,
  RouteItems.profile,
  RouteItems.notifications,
];
