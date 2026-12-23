import { auth } from './firebase.ts';

export type LocaleCode = 'en' | 'si' | 'ta';

export type StaffRole = 'admin' | 'shop_owner' | 'editor';

export interface StaffUserDto {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  hasPassword?: boolean;
  isBlocked: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ArticleDto {
  id: string;
  title: string;
  slug: string;
  content: string;
  imageUrl: string | null;
  isPublished: boolean;
  publishedAt: string | null;
  authorId?: string;
  authorName?: string;
}

export interface ProductVariantGroupDto {
  label: string;
  options: string[];
}

export interface ProductDto {
  id: string;
  name: string;
  description: string;
  priceLkr: number;
  imageUrl: string | null;
  variantGroups?: ProductVariantGroupDto[];
  isActive: boolean;
  createdById?: string;
}

export interface NoticeDto {
  id: string;
  slug: string;
  category: string;
  isPublished?: boolean;
  title: string;
  body: string;
  imageUrl?: string | null;
  publishedAt?: string;
}

export interface CommitteeMemberDto {
  id: string;
  name: string;
  role: string;
  initials: string;
  avatarUrl?: string;
  termYear: string;
}

export interface TransparencyDocDto {
  id: string;
  title: string;
  docType: string;
  fiscalYear: string;
  signedDownloadUrl: string;
}

export interface PublicationDto {
  id: string;
  slug: string;
  category: string;
  accessLevel: 'FREE';
  isPublished?: boolean;
  isFeatured?: boolean;
  title: string;
  excerpt: string;
  authorName: string;
  readTime: string;
  publishedLabel: string;
  imageUrl?: string | null;
  pdfUrl?: string | null;
  downloadCount: number;
}


export interface EventDto {
  id: string;
  slug: string;
  category: string;
  status: string;
  isPublished?: boolean;
  title: string;
  description: string;
  eventDateIso?: string;
  eventDate?: string;
  dateLabel: string;
  monthLabel: string;
  timeLabel: string;
  venue: string;
  capacity: number;
  imageUrl?: string | null;
  registrationUrl?: string | null;
}

export interface BuyerDetailsDto {
  fullName: string;
  institutionName: string;
  collegeRegNo: string;
  nationalId: string;
  contactNumber: string;
  address: string;
  email?: string;
}

export interface OrderItemDto {
  productId: string;
  name: string;
  priceLkr: number;
  quantity: number;
  subtotalLkr: number;
  selectedOptions?: Record<string, string>;
}

export type OrderPaymentStatus = 'PENDING_PAYMENT' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

export interface MerchantBankDetailsDto {
  bankName: string;
  branch: string;
  accountNumber: string;
  accountName: string;
}

export interface ShopOrderDto {
  id: string;
  orderNumber: string;
  buyer: BuyerDetailsDto;
  items: OrderItemDto[];
  totalAmountLkr: number;
  currency: 'LKR';
  status: OrderPaymentStatus;
  paymentMethod: 'PAYHERE' | 'BANK_TRANSFER';
  payherePaymentId?: string;
  bankTransferRef?: string;
  slipImageUrl?: string;
  merchantBank?: MerchantBankDetailsDto;
  createdAt: string;
  completedAt?: string;
}



export interface PayHereParamsDto {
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

export interface ApiEnvelope<T> {

  success: boolean;
  locale: LocaleCode;
  data: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
    requestId: string;
  };
}

export class ApiRequestError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

class LsuApiClient {
  // Held strictly in JS memory (never written to localStorage/sessionStorage)
  private staffAccessToken: string | null = null;

  public hasStaffToken(): boolean {
    return Boolean(this.staffAccessToken);
  }

  public clearStaffToken(): void {
    this.staffAccessToken = null;
  }

  private async getStaffAuthHeader(forceRefresh = false): Promise<string | null> {
    if (this.staffAccessToken) {
      return `Bearer ${this.staffAccessToken}`;
    }
    if (!auth.currentUser) return null;
    const token = await auth.currentUser.getIdToken(forceRefresh);
    return `Bearer ${token}`;
  }

  public async request<T>(
    path: string,
    options: RequestInit & { requireStaffAuth?: boolean; forceRefreshToken?: boolean } = {},
  ): Promise<ApiEnvelope<T>> {
    const { requireStaffAuth = false, forceRefreshToken = false, ...fetchInit } = options;
    const headers = new Headers(fetchInit.headers);

    if (fetchInit.body && typeof fetchInit.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    if (requireStaffAuth) {
      const authHeader = await this.getStaffAuthHeader(forceRefreshToken);
      if (!authHeader) {
        throw new ApiRequestError(401, 'UNAUTHORIZED', 'Please sign in with an authorized staff account.');
      }
      headers.set('Authorization', authHeader);
    }

    const res = await fetch(`/api/v1${path}`, {
      ...fetchInit,
      headers,
    });

    const json = (await res.json()) as ApiEnvelope<T>;
    if (!res.ok || !json.success) {
      throw new ApiRequestError(
        res.status,
        json.error?.code || 'API_ERROR',
        json.error?.message || `API request failed (${res.status})`,
      );
    }
    return json;
  }

  // Public Read-Only Calls
  public getHome() {
    return this.request<{ notices: NoticeDto[]; latestArticles: ArticleDto[] }>('/home');
  }

  public getAbout() {
    return this.request<{
      establishedYear: number;
      address: string;
      committee: CommitteeMemberDto[];
      transparencyDocs: TransparencyDocDto[];
    }>('/about');
  }

  public getPublicArticles(q?: string) {
    const qs = q && q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
    return this.request<{ articles: ArticleDto[] }>(`/articles${qs}`);
  }

  public getPublicProducts() {
    return this.request<{ products: ProductDto[] }>('/shop/products');
  }

  public getPublications(category?: string, q?: string) {
    const params = new URLSearchParams();
    if (category && category !== 'All') params.set('category', category);
    if (q) params.set('q', q);
    const qs = params.toString();
    return this.request<{ publications: PublicationDto[] }>(`/publications${qs ? `?${qs}` : ''}`);
  }

  public downloadPublication(id: string) {
    return this.request<{ signedUrl: string; downloadCount: number }>(`/publications/${id}/download`, {
      method: 'POST',
    });
  }

  public getEvents(category?: string) {
    const qs = category && category !== 'All' ? `?category=${encodeURIComponent(category)}` : '';
    return this.request<{ events: EventDto[] }>(`/events${qs}`);
  }

  // Staff Admin Auth & RBAC Calls (Passwordless Google Sign-In Allowlist)
  public getStaffMe(forceRefreshToken = false) {
    return this.request<{ staff: StaffUserDto }>('/admin/me', {
      requireStaffAuth: true,
      forceRefreshToken,
    });
  }

  // Staff Management (admin only)
  public listStaffUsers() {
    return this.request<{ staff: StaffUserDto[] }>('/admin/staff', { requireStaffAuth: true });
  }

  public createStaffUser(payload: { email: string; name?: string; role: StaffRole }) {
    return this.request<{ staff: StaffUserDto }>('/admin/staff', {
      method: 'POST',
      requireStaffAuth: true,
      body: JSON.stringify(payload),
    });
  }

  public updateStaffUser(
    id: string,
    payload: { name?: string; role?: StaffRole; isBlocked?: boolean },
  ) {
    return this.request<{ staff: StaffUserDto }>(`/admin/staff/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      requireStaffAuth: true,
      body: JSON.stringify(payload),
    });
  }

  public deleteStaffUser(id: string) {
    return this.request<{ deletedId: string }>(`/admin/staff/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      requireStaffAuth: true,
    });
  }

  // Articles Management (admin & editor)
  public listAdminArticles() {
    return this.request<{ articles: ArticleDto[] }>('/admin/articles', { requireStaffAuth: true });
  }

  public createArticle(payload: {
    title: string;
    slug?: string;
    content: string;
    imageUrl?: string | null;
    isPublished: boolean;
  }) {
    return this.request<{ article: ArticleDto }>('/admin/articles', {
      method: 'POST',
      requireStaffAuth: true,
      body: JSON.stringify(payload),
    });
  }

  public updateArticle(
    id: string,
    payload: {
      title?: string;
      slug?: string;
      content?: string;
      imageUrl?: string | null;
      isPublished?: boolean;
    },
  ) {
    return this.request<{ article: ArticleDto }>(`/admin/articles/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      requireStaffAuth: true,
      body: JSON.stringify(payload),
    });
  }

  public deleteArticle(id: string) {
    return this.request<{ deletedId: string }>(`/admin/articles/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      requireStaffAuth: true,
    });
  }

  public uploadArticleImage(payload: { mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; dataBase64: string }) {
    return this.request<{ imageUrl: string }>('/admin/articles/upload-image', {
      method: 'POST',
      requireStaffAuth: true,
      body: JSON.stringify(payload),
    });
  }

  // Products Management (admin & shop_owner)
  public listAdminProducts() {
    return this.request<{ products: ProductDto[] }>('/admin/products', { requireStaffAuth: true });
  }

  public createProduct(payload: {
    name: string;
    description: string;
    priceLkr: number;
    imageUrl?: string | null;
    variantGroups?: ProductVariantGroupDto[];
    isActive: boolean;
  }) {
    return this.request<{ product: ProductDto }>('/admin/products', {
      method: 'POST',
      requireStaffAuth: true,
      body: JSON.stringify(payload),
    });
  }

  public updateProduct(
    id: string,
    payload: {
      name?: string;
      description?: string;
      priceLkr?: number;
      imageUrl?: string | null;
      variantGroups?: ProductVariantGroupDto[];
      isActive?: boolean;
    },
  ) {
    return this.request<{ product: ProductDto }>(`/admin/products/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      requireStaffAuth: true,
      body: JSON.stringify(payload),
    });
  }

  public deleteProduct(id: string) {
    return this.request<{ deletedId: string }>(`/admin/products/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      requireStaffAuth: true,
    });
  }

  public uploadProductImage(payload: { mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; dataBase64: string }) {
    return this.request<{ imageUrl: string }>('/admin/products/upload-image', {
      method: 'POST',
      requireStaffAuth: true,
      body: JSON.stringify(payload),
    });
  }

  // Events Management (admin only)
  public listAdminEvents() {
    return this.request<{ events: EventDto[] }>('/admin/events', { requireStaffAuth: true });
  }

  public createEvent(payload: {
    title: string;
    description: string;
    category: 'Moot Court' | 'Seminars' | 'Socials' | 'AGM';
    status: 'UPCOMING' | 'COMPLETED' | 'CANCELLED';
    eventDate: string;
    timeLabel: string;
    venue: string;
    capacity: number;
    imageUrl?: string | null;
    registrationUrl?: string | null;
    isPublished: boolean;
  }) {
    return this.request<{ event: EventDto }>('/admin/events', {
      method: 'POST',
      requireStaffAuth: true,
      body: JSON.stringify(payload),
    });
  }

  public updateEvent(
    id: string,
    payload: {
      title?: string;
      description?: string;
      category?: 'Moot Court' | 'Seminars' | 'Socials' | 'AGM';
      status?: 'UPCOMING' | 'COMPLETED' | 'CANCELLED';
      eventDate?: string;
      timeLabel?: string;
      venue?: string;
      capacity?: number;
      imageUrl?: string | null;
      registrationUrl?: string | null;
      isPublished?: boolean;
    },
  ) {
    return this.request<{ event: EventDto }>(`/admin/events/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      requireStaffAuth: true,
      body: JSON.stringify(payload),
    });
  }

  public deleteEvent(id: string) {
    return this.request<{ deletedId: string }>(`/admin/events/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      requireStaffAuth: true,
    });
  }

  public uploadEventImage(payload: { mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; dataBase64: string }) {
    return this.request<{ imageUrl: string }>('/admin/events/upload-image', {
      method: 'POST',
      requireStaffAuth: true,
      body: JSON.stringify(payload),
    });
  }

  // Official Notices Management (admin only)
  public listAdminNotices() {
    return this.request<{ notices: NoticeDto[] }>('/admin/notices', { requireStaffAuth: true });
  }

  public createNotice(payload: {
    title: string;
    body: string;
    category: 'NOTICE' | 'CIRCULAR' | 'ELECTION' | 'WELFARE' | 'EXAM';
    imageUrl?: string | null;
    isPublished: boolean;
  }) {
    return this.request<{ notice: NoticeDto }>('/admin/notices', {
      method: 'POST',
      requireStaffAuth: true,
      body: JSON.stringify(payload),
    });
  }

  public updateNotice(
    id: string,
    payload: {
      title?: string;
      body?: string;
      category?: 'NOTICE' | 'CIRCULAR' | 'ELECTION' | 'WELFARE' | 'EXAM';
      imageUrl?: string | null;
      isPublished?: boolean;
    },
  ) {
    return this.request<{ notice: NoticeDto }>(`/admin/notices/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      requireStaffAuth: true,
      body: JSON.stringify(payload),
    });
  }

  public deleteNotice(id: string) {
    return this.request<{ deletedId: string }>(`/admin/notices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      requireStaffAuth: true,
    });
  }

  public uploadNoticeImage(payload: { mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; dataBase64: string }) {
    return this.request<{ imageUrl: string }>('/admin/notices/upload-image', {
      method: 'POST',
      requireStaffAuth: true,
      body: JSON.stringify(payload),
    });
  }

  // Publications Management (admin & editor)
  public listAdminPublications() {
    return this.request<{ publications: PublicationDto[] }>('/admin/publications', { requireStaffAuth: true });
  }

  public createPublication(payload: {
    title: string;
    category: 'Law Reviews' | 'Union Notes';
    excerpt: string;
    authorName: string;
    readTime: string;
    publishedLabel: string;
    imageUrl?: string | null;
    pdfUrl?: string | null;
    isPublished: boolean;
    isFeatured?: boolean;
  }) {
    return this.request<{ publication: PublicationDto }>('/admin/publications', {
      method: 'POST',
      requireStaffAuth: true,
      body: JSON.stringify(payload),
    });
  }

  public updatePublication(
    id: string,
    payload: {
      title?: string;
      category?: 'Law Reviews' | 'Union Notes';
      excerpt?: string;
      authorName?: string;
      readTime?: string;
      publishedLabel?: string;
      imageUrl?: string | null;
      pdfUrl?: string | null;
      isPublished?: boolean;
      isFeatured?: boolean;
    },
  ) {
    return this.request<{ publication: PublicationDto }>(`/admin/publications/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      requireStaffAuth: true,
      body: JSON.stringify(payload),
    });
  }

  public deletePublication(id: string) {
    return this.request<{ deletedId: string }>(`/admin/publications/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      requireStaffAuth: true,
    });
  }

  public uploadPublicationImage(payload: { mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; dataBase64: string }) {
    return this.request<{ imageUrl: string }>('/admin/publications/upload-image', {
      method: 'POST',
      requireStaffAuth: true,
      body: JSON.stringify(payload),
    });
  }

  public uploadPublicationPdf(payload: { mimeType: 'application/pdf'; dataBase64: string }) {
    return this.request<{ pdfUrl: string }>('/admin/publications/upload-pdf', {
      method: 'POST',
      requireStaffAuth: true,
      body: JSON.stringify(payload),
    });
  }

  // -------------------------------------------------------------------------
  // PayHere Payment Gateway & Order Endpoints
  // -------------------------------------------------------------------------
  public createPayHereCheckout(payload: {
    buyer: BuyerDetailsDto;
    items: Array<{ productId: string; quantity: number; selectedOptions?: Record<string, string> }>;
  }) {
    return this.request<{
      order: ShopOrderDto;
      payhereParams: PayHereParamsDto;
      merchantBank: MerchantBankDetailsDto;
      sandbox: boolean;
      merchantId: string;
    }>('/payments/payhere/checkout', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public createBankTransferCheckout(payload: {
    buyer: BuyerDetailsDto;
    items: Array<{ productId: string; quantity: number; selectedOptions?: Record<string, string> }>;
    bankTransferRef?: string;
    slipImageUrl?: string;
    slipBase64?: string;
    markCompleted?: boolean;
  }) {
    return this.request<{
      order: ShopOrderDto;
      merchantBank: MerchantBankDetailsDto;
    }>('/payments/bank-transfer/checkout', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public uploadPaymentSlip(payload: {
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
    dataBase64: string;
  }) {
    return this.request<{
      slipUrl: string;
    }>('/payments/upload-slip', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }



  public completePayHereTransaction(payload: {
    orderId: string;
    payherePaymentId?: string;
    simulateSuccess?: boolean;
  }) {
    return this.request<{
      order: ShopOrderDto;
      verified: boolean;
      message: string;
    }>('/payments/payhere/complete-transaction', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public getOrderStatus(orderId: string) {
    return this.request<{ order: ShopOrderDto }>(`/payments/order-status/${encodeURIComponent(orderId)}`);
  }

  public listAdminOrders() {
    return this.request<{
      orders: ShopOrderDto[];
      total: number;
      stats: {
        totalOrders: number;
        completedOrders: number;
        pendingOrders: number;
        totalRevenueLkr: number;
      };
    }>('/admin/orders', {
      requireStaffAuth: true,
    });
  }

  public updateAdminOrderStatus(id: string, status: OrderPaymentStatus) {
    return this.request<{ order: ShopOrderDto }>(`/admin/orders/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      requireStaffAuth: true,
      body: JSON.stringify({ status }),
    });
  }
}

export const apiClient = new LsuApiClient();

