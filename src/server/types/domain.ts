export const StaffRole = {
  ADMIN: 'admin',
  SHOP_OWNER: 'shop_owner',
  EDITOR: 'editor',
} as const;

export type StaffRole = (typeof StaffRole)[keyof typeof StaffRole];

export type LocaleCode = 'en' | 'si' | 'ta';

export interface LocalizedText {
  en: string;
  si?: string;
  ta?: string;
}

export function resolveLocalized(text: LocalizedText, locale: LocaleCode): string {
  if (locale === 'si' && text.si && text.si.trim().length > 0) return text.si;
  if (locale === 'ta' && text.ta && text.ta.trim().length > 0) return text.ta;
  return text.en;
}

export interface ApiSuccessResponse<T> {
  success: true;
  locale: LocaleCode;
  data: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
    requestId: string;
  };
}

// ---------------------------------------------------------------------------
// Core RBAC Database Schema Entities (StaffUser, Article, Product)
// ---------------------------------------------------------------------------

export interface StaffUserRecord {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  passwordHash?: string;
  isBlocked: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SafeStaffUserDto {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  hasPassword: boolean;
  isBlocked: boolean;
  createdAt: string;
  updatedAt: string;
}

export function toSafeStaffUser(staff: StaffUserRecord): SafeStaffUserDto {
  return {
    id: staff.id,
    email: staff.email,
    name: staff.name,
    role: staff.role,
    hasPassword: Boolean(staff.passwordHash),
    isBlocked: staff.isBlocked,
    createdAt: staff.createdAt,
    updatedAt: staff.updatedAt,
  };
}

export interface ArticleRecord {
  id: string;
  title: string;
  slug: string;
  content: string;
  imageUrl: string | null;
  isPublished: boolean;
  publishedAt: string | null;
  authorId: string;
}

export interface ProductVariantGroup {
  label: string;
  options: string[];
}

export interface ProductRecord {
  id: string;
  name: string;
  description: string;
  priceLkr: number;
  imageUrl: string | null;
  variantGroups?: ProductVariantGroup[];
  isActive: boolean;
  createdById: string;
}

// ---------------------------------------------------------------------------
// Read-Only Public Website Reference Content (No Visitor Persistence)
// ---------------------------------------------------------------------------

export interface NoticeRecord {
  id: string;
  slug: string;
  category: 'NOTICE' | 'CIRCULAR' | 'ELECTION' | 'WELFARE' | 'EXAM';
  status: 'PUBLISHED' | 'DRAFT';
  isPublished: boolean;
  title: LocalizedText;
  body: LocalizedText;
  imageUrl?: string | null;
  publishedAt: string;
}


export interface CommitteeMemberRecord {
  id: string;
  name: string;
  role: LocalizedText;
  officialEmail: string;
  initials: string;
  avatarUrl?: string;
  termYear: string;
  orderIndex: number;
}

export interface TransparencyDocRecord {
  id: string;
  title: LocalizedText;
  docType: 'FINANCIAL_SUMMARY' | 'MEETING_MINUTES' | 'CONSTITUTION' | 'AUDIT_REPORT';
  fiscalYear: string;
  fileKey: string;
  publishedAt: string;
}

export interface PublicationRecord {
  id: string;
  slug: string;
  category: 'Law Reviews' | 'Union Notes';
  accessLevel: 'FREE';
  status: 'PUBLISHED' | 'DRAFT';
  isPublished: boolean;
  isFeatured?: boolean;
  title: LocalizedText;
  excerpt: LocalizedText;
  authorName: string;
  readTime: string;
  publishedLabel: string;
  imageUrl?: string | null;
  pdfUrl?: string | null;
  pdfKey: string;
  downloadCount: number;
}


export interface EventRecord {
  id: string;
  slug: string;
  category: 'Moot Court' | 'Seminars' | 'Socials' | 'AGM';
  status: 'UPCOMING' | 'COMPLETED' | 'CANCELLED';
  isPublished: boolean;
  title: LocalizedText;
  description: LocalizedText;
  eventDateIso: string;
  dateLabel: string;
  monthLabel: string;
  timeLabel: string;
  venue: LocalizedText;
  capacity: number;
  imageUrl?: string | null;
  registrationUrl?: string | null;
}

// ---------------------------------------------------------------------------
// Shop Orders & PayHere Payment Gateway Entities
// ---------------------------------------------------------------------------

export interface BuyerDetails {
  fullName: string;
  institutionName: string;
  collegeRegNo: string;
  nationalId: string;
  contactNumber: string; // WhatsApp / Contact Number
  address: string;
  email?: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  priceLkr: number;
  quantity: number;
  subtotalLkr: number;
  selectedOptions?: Record<string, string>;
}

export type OrderPaymentStatus = 'PENDING_PAYMENT' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

export interface MerchantBankDetails {
  bankName: string;
  branch: string;
  accountNumber: string;
  accountName: string;
}

export interface ShopOrderRecord {
  id: string;
  orderNumber: string;
  buyer: BuyerDetails;
  items: OrderItem[];
  totalAmountLkr: number;
  currency: 'LKR';
  status: OrderPaymentStatus;
  paymentMethod: 'PAYHERE' | 'BANK_TRANSFER';
  payherePaymentId?: string;
  bankTransferRef?: string;
  slipImageUrl?: string;
  merchantBank?: MerchantBankDetails;
  createdAt: string;
  completedAt?: string;
}



export interface PayHereCheckoutParams {
  sandbox: boolean;
  merchant_id: string;
  return_url: string;
  cancel_url: string;
  notify_url: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  order_id: string;
  items: string;
  currency: string;
  amount: string;
  hash: string;
  custom_1: string;
  custom_2: string;
}
