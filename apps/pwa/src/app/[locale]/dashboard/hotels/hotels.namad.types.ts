import { AdminHotel, AdminHotelCity } from './hotels.types';

export type NamadCategory = 'new' | 'updated' | 'unchanged' | 'invalid' | 'pending';
export type NamadRunStatus = 'preview' | 'applying' | 'applied' | 'failed' | 'cancelled';
export type NamadCounts = Record<NamadCategory | 'processed', number>;

interface NamadScope {
  id?: string;
  label: string;
  level: 'province' | 'freeZone' | 'settlement' | 'county';
}

export interface NamadOfficial {
  observedAt: string;
  parent: NamadScope;
  child: NamadScope;
  row: {
    code?: string;
    id?: number | string;
    title?: string;
    titleEn?: string;
    addr?: string;
    tel?: string;
    webSite?: string;
    star?: number | string;
    map?: string;
    eghamatTypeTitle?: string;
    degreeTitle?: string;
    stActivity?: boolean | number | string;
    stActivityTitle?: string;
    provinceTitle?: string;
    cityTitle?: string;
  };
}

export interface HotelPinEvidence {
  source: 'manual' | 'namad' | 'hotel' | 'agency' | 'osm';
  precision: 'entrance' | 'property' | 'footprint';
  reviewState: 'reviewed' | 'validated';
  observedAt: string;
  reference?: string;
  comparison?: string;
}

interface HotelPoint { latitude: number; longitude: number }
export interface NamadFallbackPin extends HotelPoint {
  source: 'hotel' | 'agency' | 'osm';
  precision: HotelPinEvidence['precision'];
  reference: string;
  comparison: string;
}

export interface NamadReview {
  revision: string;
  cityId?: number;
  localityEvidence?: string;
  hotelId?: number;
  confirmDistinct?: boolean;
  pin?: 'keep' | 'namad' | NamadFallbackPin;
  defer?: boolean;
}

export interface NamadRow {
  index: number;
  code?: string;
  official?: NamadOfficial;
  category: NamadCategory;
  reasons: string[];
  invalidFields?: string[];
  revision: string;
  countryId?: number;
  provinceId?: number;
  city?: AdminHotelCity;
  candidates: AdminHotelCity[];
  hotel?: AdminHotel;
  duplicateIds: number[];
  point?: HotelPoint;
  pinEvidence?: HotelPinEvidence;
  decision?: Omit<NamadReview, 'revision'>;
  appliedHotelId?: number;
}

export interface NamadPreview {
  snapshot: Pick<NamadOfficial, 'parent' | 'child' | 'observedAt'>;
  rows: NamadRow[];
  counts: NamadCounts;
}

export interface NamadRunSummary {
  id: number;
  status: NamadRunStatus;
  parent: NamadScope;
  child: NamadScope;
  observedAt: string;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  failure?: 'apply_failed';
  counts: NamadCounts;
}

export type NamadRun = NamadRunSummary & NamadPreview;

export interface NamadOption {
  id: string;
  label: string;
}

export interface NamadFilters {
  regionId?: string;
  localityId?: string;
}

export interface NamadDownload {
  id: number;
  status: 'running' | 'completed' | 'failed';
  checked: number;
  found: number;
  failedScopes: string[];
  createdAt: string;
}
