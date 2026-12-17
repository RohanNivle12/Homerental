export type Role = 'TENANT' | 'OWNER' | 'ADMIN';

export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'PENDING_VERIFICATION';

export type PropertyType =
  | 'APARTMENT'
  | 'INDEPENDENT_HOUSE'
  | 'VILLA'
  | 'STUDIO'
  | 'PENTHOUSE'
  | 'PG';

export type FurnishingStatus = 'FURNISHED' | 'SEMI_FURNISHED' | 'UNFURNISHED';

export type PropertyStatus = 'DRAFT' | 'AVAILABLE' | 'ACTIVE' | 'RENTED' | 'PAUSED' | 'INACTIVE';

export type ModerationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type InquiryStatus = 'NEW' | 'RESPONDED' | 'CLOSED';

export type VisitStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'COMPLETED';

export type VerificationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface User {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: Role;
  accountStatus: AccountStatus;
  avatarUrl: string | null;
  createdAt: string;
  ownerVerification?: {
    status: VerificationStatus;
    documentType?: string;
  } | null;
}

export interface Amenity {
  id: string;
  name: string;
  iconKey: string;
  category: string;
}

export interface PropertyImage {
  id: string;
  url: string;
  publicId?: string | null;
  isPrimary: boolean;
  order: number;
}

export interface Property {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  propertyType: PropertyType;
  address: string;
  locality: string;
  city: string;
  state: string;
  postalCode: string;
  latitude: number;
  longitude: number;
  monthlyRent: number | string;
  securityDeposit: number | string;
  bedrooms: number;
  bathrooms: number;
  area: number;
  furnishing: FurnishingStatus;
  availableFrom: string;
  status: PropertyStatus;
  stateId?: string | null;
  districtId?: string | null;
  subdistrictId?: string | null;
  villageId?: string | null;
  localityId?: string | null;
  manualDistrictName?: string | null;
  manualTalukaName?: string | null;
  manualVillageName?: string | null;
  manualTownName?: string | null;
  manualLocalityName?: string | null;
  locationVerificationStatus?: 'VERIFIED' | 'UNVERIFIED' | 'REJECTED';
  stateRel?: { id: string; name: string; lgdCode?: string | null } | null;
  districtRel?: { id: string; name: string; lgdCode?: string | null; region?: string | null } | null;
  subdistrictRel?: { id: string; name: string; lgdCode?: string | null } | null;
  villageRel?: { id: string; name: string; lgdCode?: string | null } | null;
  localityRel?: { id: string; name: string; pincode?: string | null } | null;
  // PG and Accommodation Fields
  accommodationType?: string | null;
  pgSharingType?: string | null;
  pgGender?: string | null;
  pgFoodIncluded?: boolean;
  pgFoodType?: string | null;
  pgTotalBeds?: number | null;
  pgAvailableBeds?: number | null;
  pgAttachedBathroom?: boolean;
  pgRules?: string | null;
  moderationStatus: ModerationStatus;
  rejectionReason?: string | null;
  energyBillUrl?: string | null;
  viewsCount: number;
  averageRating?: number;
  reviewCount?: number;
  createdAt: string;
  updatedAt: string;
  images: PropertyImage[];
  amenities?: { amenity: Amenity }[];
  owner?: {
    id: string;
    fullName: string;
    phone?: string | null;
    avatarUrl?: string | null;
    createdAt?: string;
    ownerVerification?: {
      status: VerificationStatus;
    } | null;
  };
  _count?: {
    inquiries: number;
    visitRequests: number;
    favorites: number;
  };
}

export interface Inquiry {
  id: string;
  propertyId: string;
  tenantId: string;
  message: string;
  ownerReply?: string | null;
  status: InquiryStatus;
  createdAt: string;
  updatedAt: string;
  property?: Property;
  tenant?: User;
}

export interface VisitRequest {
  id: string;
  propertyId: string;
  tenantId: string;
  visitDate: string;
  timeSlot: string;
  notes?: string | null;
  ownerNotes?: string | null;
  status: VisitStatus;
  createdAt: string;
  updatedAt: string;
  property?: Property;
  tenant?: User;
}

export interface Notification {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  linkUrl?: string | null;
  createdAt: string;
}

export interface PropertyReport {
  id: string;
  propertyId: string;
  reporterId: string;
  reason: string;
  details?: string | null;
  status: 'PENDING' | 'RESOLVED' | 'DISMISSED';
  adminNotes?: string | null;
  createdAt: string;
  reporter?: User;
  property?: Property;
}

export interface OwnerVerification {
  id: string;
  userId: string;
  documentType: string;
  documentUrl: string;
  status: VerificationStatus;
  rejectionReason?: string | null;
  adminNotes?: string | null;
  createdAt: string;
  user?: User;
}

export interface AuditLog {
  id: string;
  performedById?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: string | null;
  ipAddress?: string | null;
  createdAt: string;
  performedBy?: User | null;
}

export interface SearchFilters {
  city?: string;
  locality?: string;
  state?: string;
  postalCode?: string;
  pincode?: string;
  stateId?: string;
  districtId?: string;
  subdistrictId?: string;
  villageId?: string;
  localityId?: string;
  locationText?: string;
  search?: string;
  minRent?: number;
  maxRent?: number;
  bedrooms?: string;
  bathrooms?: string;
  propertyType?: string;
  accommodationType?: string;
  pgGender?: string;
  pgSharingType?: string;
  pgFoodIncluded?: boolean;
  furnishing?: string;
  amenities?: string;
  status?: 'AVAILABLE' | 'RENTED' | 'ALL';
  includeRented?: boolean;
  sortBy?: 'newest' | 'rent_asc' | 'rent_desc' | 'area_desc';
  page?: number;
  limit?: number;
  ownerVerifiedOnly?: boolean;
}

export interface State {
  id: string;
  code: string;
  lgdCode?: string | null;
  name: string;
  nameLocal?: string | null;
  type: 'STATE' | 'UT';
  _count?: {
    districts: number;
    properties: number;
  };
}

export interface District {
  id: string;
  stateId: string;
  name: string;
  nameLocal?: string | null;
  headquarters?: string | null;
  region?: string | null;
  lgdCode?: string | null;
  census2011Code?: string | null;
  aliases?: string | null;
  _count?: {
    subdistricts: number;
    properties: number;
  };
}

export interface Subdistrict {
  id: string;
  districtId: string;
  name: string;
  nameLocal?: string | null;
  lgdCode?: string | null;
  census2011Code?: string | null;
  aliases?: string | null;
  _count?: {
    villages: number;
    properties: number;
  };
}

export interface Village {
  id: string;
  subdistrictId: string;
  name: string;
  nameLocal?: string | null;
  lgdCode?: string | null;
  isUrban: boolean;
  _count?: {
    properties: number;
  };
}

export interface Locality {
  id: string;
  districtId: string;
  subdistrictId?: string | null;
  villageId?: string | null;
  name: string;
  pincode?: string | null;
  isVerified: boolean;
}

export interface LocationSearchResult {
  type: 'STATE' | 'DISTRICT' | 'SUBDISTRICT' | 'VILLAGE' | 'LOCALITY' | 'PINCODE' | 'MANUAL';
  id: string;
  name: string;
  breadcrumb: string;
  level?: string;
  status?: string;
  stateId?: string;
  stateName?: string;
  districtId?: string;
  districtName?: string;
  subdistrictId?: string;
  subdistrictName?: string;
  villageId?: string;
  villageName?: string;
  localityId?: string;
  locality?: string;
  pincode?: string;
  latitude?: number;
  longitude?: number;
}

export interface UnverifiedLocationEntry {
  id: string;
  level: 'DISTRICT' | 'TALUKA' | 'VILLAGE' | 'TOWN' | 'LOCALITY';
  enteredName: string;
  normalizedName: string;
  correctedName?: string | null;
  stateId?: string | null;
  districtId?: string | null;
  subdistrictId?: string | null;
  villageId?: string | null;
  pincode?: string | null;
  propertyId?: string | null;
  submissionCount: number;
  status: 'UNVERIFIED' | 'APPROVED' | 'MATCHED' | 'REJECTED';
  matchedLocationId?: string | null;
  adminNotes?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  stateRel?: { id: string; name: string; lgdCode?: string | null } | null;
  districtRel?: { id: string; name: string; lgdCode?: string | null; region?: string | null } | null;
  subdistrictRel?: { id: string; name: string; lgdCode?: string | null } | null;
  villageRel?: { id: string; name: string; lgdCode?: string | null } | null;
  reviewedBy?: { id: string; fullName: string; email: string } | null;
  property?: {
    id: string;
    title: string;
    city: string;
    state: string;
    postalCode: string;
    manualDistrictName?: string | null;
    manualTalukaName?: string | null;
    manualVillageName?: string | null;
    manualTownName?: string | null;
    manualLocalityName?: string | null;
    locationVerificationStatus?: string;
    owner?: { id: string; fullName: string; email: string } | null;
  } | null;
  candidates?: Array<{ id: string; name: string; subtitle?: string }>;
}

export interface ReviewReply {
  id: string;
  replyText: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
}

export interface PropertyReview {
  id: string;
  propertyId: string;
  overallRating: number;
  conditionRating: number;
  locationRating: number;
  cleanlinessRating: number;
  communicationRating: number;
  valueRating: number;
  comment: string;
  photoUrls: string[];
  isVerifiedTenant: boolean;
  verifiedVia?: string | null;
  helpfulCount: number;
  viewerMarkedHelpful?: boolean;
  isOwnReview?: boolean;
  moderationStatus?: 'PUBLISHED' | 'FLAGGED' | 'HIDDEN';
  reviewerName?: string;
  reviewerAvatarUrl?: string | null;
  alreadyReportedByOwner?: boolean;
  reply?: ReviewReply | null;
  property?: {
    id: string;
    title: string;
    locality: string;
    city: string;
    propertyType?: string;
    images?: { url: string }[];
  };
  createdAt: string;
  updatedAt: string;
}

export interface PropertyReviewStats {
  totalReviews: number;
  averageRating: number;
  verifiedCount: number;
  distribution: Record<number, number>;
  categoryAverages: {
    condition: number;
    location: number;
    cleanliness: number;
    communication: number;
    value: number;
  };
}

export interface ReviewViewerContext {
  isAuthenticated: boolean;
  isOwner: boolean;
  hasReviewed: boolean;
  canReview: boolean;
  isVerifiedTenant: boolean;
  verifiedVia?: string | null;
  existingReview?: PropertyReview | null;
}

export type FeedbackCategory =
  | 'WEBSITE_BUG'
  | 'LISTING_PROBLEM'
  | 'LOCATION_INCORRECT'
  | 'SEARCH_FILTER_PROBLEM'
  | 'MAP_PROBLEM'
  | 'OWNER_EXPERIENCE'
  | 'TENANT_EXPERIENCE'
  | 'FEATURE_REQUEST'
  | 'OTHER';

export type FeedbackStatus =
  | 'NEW'
  | 'UNDER_REVIEW'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'REJECTED';

export interface FeedbackAttachment {
  id: string;
  mimeType?: string | null;
  originalName?: string | null;
  createdAt: string;
}

export interface FeedbackAdminNote {
  id: string;
  note: string;
  createdAt: string;
  admin?: { id: string; fullName: string };
}

export interface UserFeedback {
  id: string;
  userId?: string;
  category: FeedbackCategory;
  subject: string;
  description: string;
  contactPreference?: string | null;
  status: FeedbackStatus;
  adminReply?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  attachments?: FeedbackAttachment[];
  adminNotes?: FeedbackAdminNote[];
  user?: {
    id: string;
    fullName: string;
    email: string;
    phone?: string | null;
    role: Role;
  };
}

