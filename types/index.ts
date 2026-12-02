import type { ObjectId } from "mongodb";

export type RecordStatus = "active" | "disabled";

export type AnalyticsEventType =
  | "page_view"
  | "unlock_click"
  | "unlock_complete"
  | "content_access";

export interface AdminDocument {
  _id?: ObjectId;
  username: string;
  email: string;
  passwordHash: string;
  role: "superadmin" | "admin";
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminPublic {
  id: string;
  username: string;
  email: string;
  role: "superadmin" | "admin";
  createdAt: string;
}

export interface AdDocument {
  _id?: ObjectId;
  name: string;
  url: string;
  status: RecordStatus;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdDTO {
  id: string;
  name: string;
  url: string;
  status: RecordStatus;
  isDefault: boolean;
  linkCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface LinkDocument {
  _id?: ObjectId;
  title: string;
  slug: string;
  adId: ObjectId;
  destinationUrl: string;
  timerDuration: number;
  status: RecordStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface LinkDTO {
  id: string;
  title: string;
  slug: string;
  adId: string;
  adName: string;
  adStatus: RecordStatus | "missing";
  destinationUrl: string;
  timerDuration: number;
  status: RecordStatus;
  unlockClicks: number;
  contentAccesses: number;
  pageViews: number;
  createdAt: string;
  updatedAt: string;
}

export interface UnlockSessionDocument {
  _id?: ObjectId;
  linkId: ObjectId;
  sessionTokenHash: string;
  startedAt: Date;
  expiresAt: Date;
  completedAt: Date | null;
  createdAt: Date;
}

export interface AnalyticsDocument {
  _id?: ObjectId;
  linkId: ObjectId;
  eventType: AnalyticsEventType;
  sessionId: string;
  createdAt: Date;
}

export interface DashboardStats {
  totalLinks: number;
  activeLinks: number;
  disabledLinks: number;
  totalPageViews: number;
  totalUnlockClicks: number;
  totalSuccessfulUnlocks: number;
  totalContentAccesses: number;
  conversionRate: number;
}

export interface RecentActivityItem {
  id: string;
  linkId: string;
  linkTitle: string;
  linkSlug: string;
  eventType: AnalyticsEventType;
  createdAt: string;
}

export interface DailyMetric {
  date: string;
  pageViews: number;
  unlockClicks: number;
  successfulUnlocks: number;
  contentAccesses: number;
}

export interface LinkPerformance {
  id: string;
  title: string;
  slug: string;
  status: RecordStatus;
  adName: string;
  pageViews: number;
  unlockClicks: number;
  successfulUnlocks: number;
  contentAccesses: number;
  conversionRate: number;
}
