import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  ArrowLeft,
  Ban,
  BookOpen,
  Calendar,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Filter,
  Lock,
  LogOut,
  Megaphone,
  Newspaper,
  Pencil,
  Plus,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  ApiRequestError,
  apiClient,
  type ArticleDto,
  type EventDto,
  type NoticeDto,
  type OrderPaymentStatus,
  type ProductDto,
  type ProductVariantGroupDto,
  type PublicationDto,
  type ShopOrderDto,
  type StaffRole,
  type StaffUserDto,
} from '../lib/apiClient.ts';
import { auth, logOutFirebase, signInWithGoogle } from '../lib/firebase.ts';

type AdminTab = 'staff' | 'articles' | 'products' | 'orders' | 'events' | 'notices' | 'publications';


const ROOT_ADMIN_EMAIL = 'shoanuperera@gmail.com';

interface Props {
  onStaffSessionChange: (staff: StaffUserDto | null) => void;
  onExitAdmin: () => void;
  onCatalogUpdated: () => void;
  onToast: (message: string, type?: 'success' | 'info' | 'error') => void;
}

const ROLE_LABELS: Record<StaffRole, string> = {
  admin: 'Admin (Full Access)',
  shop_owner: 'Shop Owner',
  editor: 'Editor (News & Publications)',
};

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function formatOrderOptions(selectedOptions?: Record<string, string>): string {
  if (!selectedOptions) return '';
  const entries = Object.entries(selectedOptions);
  if (entries.length === 0) return '';
  return entries.map(([k, v]) => `${k}: ${v}`).join(', ');
}

function parseVariantOptions(text: string): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const raw of text.split(',')) {
    const val = raw.trim();
    if (!val) continue;
    const key = val.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(val);
  }
  return list;
}

export function AdminConsole({
  onStaffSessionChange,
  onExitAdmin,
  onCatalogUpdated,
  onToast,
}: Props) {
  const [authChecking, setAuthChecking] = useState(true);
  const [signInBusy, setSignInBusy] = useState(false);
  const [staff, setStaff] = useState<StaffUserDto | null>(null);
  const [accessDeniedMessage, setAccessDeniedMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab | null>(null);

  // Staff Management state (admin only - email-based role grants, no passwords)
  const [staffList, setStaffList] = useState<StaffUserDto[]>([]);
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<StaffRole>('editor');
  const [staffBusy, setStaffBusy] = useState(false);

  // Articles Management state (admin & editor)
  const [articles, setArticles] = useState<ArticleDto[]>([]);
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);
  const [articleTitle, setArticleTitle] = useState('');
  const [articleSlug, setArticleSlug] = useState('');
  const [articleContent, setArticleContent] = useState('');
  const [articleImageUrl, setArticleImageUrl] = useState('');
  const [articlePublished, setArticlePublished] = useState(true);
  const [articleBusy, setArticleBusy] = useState(false);
  const [articleUploading, setArticleUploading] = useState(false);

  // Products Management state (admin & shop_owner)
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productName, setProductName] = useState('');
  const [productPrice, setProductPrice] = useState('');
  const [productDesc, setProductDesc] = useState('');
  const [productImageUrl, setProductImageUrl] = useState('');
  const [productVariantDrafts, setProductVariantDrafts] = useState<Array<{ label: string; optionsText: string }>>([]);
  const [productActive, setProductActive] = useState(true);
  const [productBusy, setProductBusy] = useState(false);
  const [productUploading, setProductUploading] = useState(false);

  // Events Management state (admin only)
  const [eventsList, setEventsList] = useState<EventDto[]>([]);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [eventTitle, setEventTitle] = useState('');
  const [eventCategory, setEventCategory] = useState<'Moot Court' | 'Seminars' | 'Socials' | 'AGM'>('Moot Court');
  const [eventStatus, setEventStatus] = useState<'UPCOMING' | 'COMPLETED' | 'CANCELLED'>('UPCOMING');
  const [eventDate, setEventDate] = useState('2027-01-20');
  const [eventTimeLabel, setEventTimeLabel] = useState('09:00 AM – 01:00 PM');
  const [eventVenue, setEventVenue] = useState('');
  const [eventCapacity, setEventCapacity] = useState('150');
  const [eventDesc, setEventDesc] = useState('');
  const [eventImageUrl, setEventImageUrl] = useState('');
  const [eventUploading, setEventUploading] = useState(false);
  const [eventRegistrationUrl, setEventRegistrationUrl] = useState('');
  const [eventPublished, setEventPublished] = useState(true);
  const [eventBusy, setEventBusy] = useState(false);

  // Notices Management state (admin only)
  const [noticesList, setNoticesList] = useState<NoticeDto[]>([]);
  const [editingNoticeId, setEditingNoticeId] = useState<string | null>(null);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeCategory, setNoticeCategory] = useState<'NOTICE' | 'CIRCULAR' | 'ELECTION' | 'WELFARE' | 'EXAM'>('NOTICE');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeImageUrl, setNoticeImageUrl] = useState('');
  const [noticeUploading, setNoticeUploading] = useState(false);
  const [noticePublished, setNoticePublished] = useState(true);
  const [noticeBusy, setNoticeBusy] = useState(false);

  // Publications Management state (admin & editor)
  const [publicationsList, setPublicationsList] = useState<PublicationDto[]>([]);
  const [editingPubId, setEditingPubId] = useState<string | null>(null);
  const [pubTitle, setPubTitle] = useState('');
  const [pubCategory, setPubCategory] = useState<'Law Reviews' | 'Union Notes'>('Law Reviews');
  const [pubAuthor, setPubAuthor] = useState('');
  const [pubReadTime, setPubReadTime] = useState('10 min read');
  const [pubDateLabel, setPubDateLabel] = useState('Dec 2026');
  const [pubExcerpt, setPubExcerpt] = useState('');
  const [pubImageUrl, setPubImageUrl] = useState('');
  const [pubImageUploading, setPubImageUploading] = useState(false);
  const [pubPdfUrl, setPubPdfUrl] = useState('');
  const [pubPdfUploading, setPubPdfUploading] = useState(false);
  const [pubPdfFileName, setPubPdfFileName] = useState('');
  const [pubPublished, setPubPublished] = useState(true);
  const [pubFeatured, setPubFeatured] = useState(false);
  const [pubBusy, setPubBusy] = useState(false);

  // Orders & Payments state (admin & shop_owner)
  const [ordersList, setOrdersList] = useState<ShopOrderDto[]>([]);
  const [ordersBusy, setOrdersBusy] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'ALL' | OrderPaymentStatus>('ALL');
  const [selectedOrder, setSelectedOrder] = useState<ShopOrderDto | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const allowedTabs = useMemo<AdminTab[]>(() => {
    if (!staff) return [];
    if (staff.role === 'admin') return ['staff', 'articles', 'products', 'orders', 'events', 'notices', 'publications'];
    if (staff.role === 'shop_owner') return ['products', 'orders'];
    if (staff.role === 'editor') return ['articles', 'publications'];
    return [];
  }, [staff]);


  const handleAuthFailure = useCallback(
    async (err: unknown) => {
      if (err instanceof ApiRequestError && (err.status === 403 || err.status === 401)) {
        const deniedMsg = err.message || 'Access denied.';
        setStaff(null);
        onStaffSessionChange(null);
        setActiveTab(null);
        apiClient.clearStaffToken();
        if (err.status === 403) {
          setAccessDeniedMessage(`403 Forbidden — ${deniedMsg}`);
          await logOutFirebase().catch(() => undefined);
        }
        return true;
      }
      return false;
    },
    [onStaffSessionChange],
  );

  const verifyCurrentSession = useCallback(
    async (forceRefresh = false) => {
      if (!auth.currentUser) {
        setStaff(null);
        onStaffSessionChange(null);
        setActiveTab(null);
        setAuthChecking(false);
        return;
      }

      try {
        const res = await apiClient.getStaffMe(forceRefresh);
        const me = res.data.staff;
        setStaff(me);
        onStaffSessionChange(me);
        setAccessDeniedMessage(null);
        setActiveTab((prev) => {
          if (me.role === 'admin') return prev || 'staff';
          if (me.role === 'shop_owner') return 'products';
          return 'articles';
        });
      } catch (err) {
        await handleAuthFailure(err);
      } finally {
        setAuthChecking(false);
      }
    },
    [handleAuthFailure, onStaffSessionChange],
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (!fbUser) {
        setStaff(null);
        onStaffSessionChange(null);
        setActiveTab(null);
        setAuthChecking(false);
        return;
      }
      void verifyCurrentSession(false);
    });
    return unsub;
  }, [verifyCurrentSession, onStaffSessionChange]);

  // Keep activeTab strictly within permitted tabs for current role
  useEffect(() => {
    if (allowedTabs.length > 0 && (!activeTab || !allowedTabs.includes(activeTab))) {
      setActiveTab(allowedTabs[0]);
    }
  }, [allowedTabs, activeTab]);

  const loadTabData = useCallback(
    async (tab: AdminTab | null, currentStaff: StaffUserDto | null) => {
      if (!tab || !currentStaff) return;
      try {
        if (tab === 'staff' && currentStaff.role === 'admin') {
          const res = await apiClient.listStaffUsers();
          setStaffList(res.data.staff);
        } else if (tab === 'articles' && (currentStaff.role === 'admin' || currentStaff.role === 'editor')) {
          const res = await apiClient.listAdminArticles();
          setArticles(res.data.articles);
        } else if (tab === 'products' && (currentStaff.role === 'admin' || currentStaff.role === 'shop_owner')) {
          const res = await apiClient.listAdminProducts();
          setProducts(res.data.products);
        } else if (tab === 'orders' && (currentStaff.role === 'admin' || currentStaff.role === 'shop_owner')) {
          setOrdersBusy(true);
          try {
            const res = await apiClient.listAdminOrders();
            setOrdersList(res.data.orders);
          } finally {
            setOrdersBusy(false);
          }
        } else if (tab === 'events' && currentStaff.role === 'admin') {

          const res = await apiClient.listAdminEvents();
          setEventsList(res.data.events);
        } else if (tab === 'notices' && currentStaff.role === 'admin') {
          const res = await apiClient.listAdminNotices();
          setNoticesList(res.data.notices);
        } else if (tab === 'publications' && (currentStaff.role === 'admin' || currentStaff.role === 'editor')) {
          const res = await apiClient.listAdminPublications();
          setPublicationsList(res.data.publications);
        }
      } catch (err) {
        const handled = await handleAuthFailure(err);
        if (!handled) {
          onToast(err instanceof Error ? err.message : 'Could not load admin records', 'error');
        }
      }
    },
    [handleAuthFailure, onToast],
  );

  useEffect(() => {
    void loadTabData(activeTab, staff);
  }, [activeTab, staff, loadTabData]);

  async function handleGoogleSignIn() {
    setSignInBusy(true);
    setAccessDeniedMessage(null);
    try {
      apiClient.clearStaffToken();
      await signInWithGoogle();
      await verifyCurrentSession(true);
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) {
        const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
        setAccessDeniedMessage(msg);
      }
    } finally {
      setSignInBusy(false);
    }
  }

  async function handleSignOut() {
    apiClient.clearStaffToken();
    await logOutFirebase().catch(() => undefined);
    setStaff(null);
    onStaffSessionChange(null);
    setActiveTab(null);
    setAccessDeniedMessage(null);
    onToast('Signed out of Staff Console', 'info');
  }

  // -------------------------------------------------------------------------
  // Staff Role Grant Management (admin only, email-based, no passwords)
  // -------------------------------------------------------------------------
  async function handleCreateStaff(e: FormEvent) {
    e.preventDefault();
    setStaffBusy(true);
    try {
      const res = await apiClient.createStaffUser({
        email: newStaffEmail.trim(),
        ...(newStaffName.trim().length >= 2 ? { name: newStaffName.trim() } : {}),
        role: newStaffRole,
      });
      setStaffList((prev) => [...prev, res.data.staff]);
      setNewStaffEmail('');
      setNewStaffName('');
      setNewStaffRole('editor');
      onToast(`Granted ${res.data.staff.role.replace('_', ' ')} access to ${res.data.staff.email}`, 'success');
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Failed to grant email access', 'error');
    } finally {
      setStaffBusy(false);
    }
  }

  async function handleUpdateStaffRole(target: StaffUserDto, role: StaffRole) {
    const isRoot = target.email.toLowerCase() === ROOT_ADMIN_EMAIL;
    if (isRoot) {
      onToast('The Root Administrator role cannot be changed.', 'error');
      return;
    }
    if (staff && (target.id === staff.id || target.email === staff.email)) {
      onToast('You cannot demote or change your own admin role.', 'error');
      return;
    }
    try {
      const res = await apiClient.updateStaffUser(target.id, { role });
      setStaffList((prev) => prev.map((s) => (s.id === target.id ? res.data.staff : s)));
      onToast(`Updated role for ${target.email} to ${role.replace('_', ' ')}`, 'success');
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Failed to update role', 'error');
    }
  }

  async function handleToggleStaffBlock(target: StaffUserDto) {
    const isRoot = target.email.toLowerCase() === ROOT_ADMIN_EMAIL;
    if (isRoot) {
      onToast('The Root Administrator account cannot be blocked.', 'error');
      return;
    }
    if (staff && (target.id === staff.id || target.email === staff.email)) {
      onToast('You cannot block your own admin account.', 'error');
      return;
    }
    try {
      const res = await apiClient.updateStaffUser(target.id, { isBlocked: !target.isBlocked });
      setStaffList((prev) => prev.map((s) => (s.id === target.id ? res.data.staff : s)));
      onToast(
        res.data.staff.isBlocked
          ? `Revoked access for ${target.email}`
          : `Restored access for ${target.email}`,
        res.data.staff.isBlocked ? 'info' : 'success',
      );
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Failed to update access status', 'error');
    }
  }

  async function handleDeleteStaff(target: StaffUserDto) {
    const isRoot = target.email.toLowerCase() === ROOT_ADMIN_EMAIL;
    if (isRoot) {
      onToast('The Root Administrator account cannot be removed.', 'error');
      return;
    }
    if (staff && (target.id === staff.id || target.email === staff.email)) {
      onToast('You cannot remove your own admin account.', 'error');
      return;
    }
    try {
      await apiClient.deleteStaffUser(target.id);
      setStaffList((prev) => prev.filter((s) => s.id !== target.id));
      onToast(`Removed ${target.email} from authorized emails`, 'info');
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Failed to remove email access', 'error');
    }
  }

  // -------------------------------------------------------------------------
  // Article Actions (admin & editor)
  // -------------------------------------------------------------------------
  function resetArticleForm() {
    setEditingArticleId(null);
    setArticleTitle('');
    setArticleSlug('');
    setArticleContent('');
    setArticleImageUrl('');
    setArticlePublished(true);
  }

  function startEditArticle(a: ArticleDto) {
    setEditingArticleId(a.id);
    setArticleTitle(a.title);
    setArticleSlug(a.slug);
    setArticleContent(a.content);
    setArticleImageUrl(a.imageUrl || '');
    setArticlePublished(a.isPublished);
  }

  async function handleArticleImageFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      onToast('Please upload a JPG, PNG, or WebP image.', 'error');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      onToast('Image must be 4 MB or smaller.', 'error');
      return;
    }

    setArticleUploading(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const res = await apiClient.uploadArticleImage({
        mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
        dataBase64,
      });
      setArticleImageUrl(res.data.imageUrl);
      onToast('Article image uploaded successfully', 'success');
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Image upload failed', 'error');
    } finally {
      setArticleUploading(false);
    }
  }

  async function handleSaveArticle(e: FormEvent) {
    e.preventDefault();
    setArticleBusy(true);
    try {
      if (editingArticleId) {
        const res = await apiClient.updateArticle(editingArticleId, {
          title: articleTitle.trim(),
          slug: articleSlug.trim() || undefined,
          content: articleContent.trim(),
          imageUrl: articleImageUrl.trim() || null,
          isPublished: articlePublished,
        });
        setArticles((prev) => prev.map((a) => (a.id === editingArticleId ? res.data.article : a)));
        onToast('News article updated', 'success');
      } else {
        const res = await apiClient.createArticle({
          title: articleTitle.trim(),
          slug: articleSlug.trim() || undefined,
          content: articleContent.trim(),
          imageUrl: articleImageUrl.trim() || null,
          isPublished: articlePublished,
        });
        setArticles((prev) => [res.data.article, ...prev]);
        onToast(articlePublished ? 'Article published to website' : 'Article saved as draft', 'success');
      }
      resetArticleForm();
      onCatalogUpdated();
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Could not save article', 'error');
    } finally {
      setArticleBusy(false);
    }
  }

  async function handleToggleArticlePublish(article: ArticleDto) {
    try {
      const res = await apiClient.updateArticle(article.id, { isPublished: !article.isPublished });
      setArticles((prev) => prev.map((a) => (a.id === article.id ? res.data.article : a)));
      onCatalogUpdated();
      onToast(res.data.article.isPublished ? 'Article published' : 'Article unpublished (draft)', 'info');
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Could not update publish status', 'error');
    }
  }

  async function handleDeleteArticle(article: ArticleDto) {
    try {
      await apiClient.deleteArticle(article.id);
      setArticles((prev) => prev.filter((a) => a.id !== article.id));
      if (editingArticleId === article.id) resetArticleForm();
      onCatalogUpdated();
      onToast('Article deleted', 'info');
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Could not delete article', 'error');
    }
  }

  // -------------------------------------------------------------------------
  // Product Actions (admin & shop_owner)
  // -------------------------------------------------------------------------
  function resetProductForm() {
    setEditingProductId(null);
    setProductName('');
    setProductPrice('');
    setProductDesc('');
    setProductImageUrl('');
    setProductVariantDrafts([]);
    setProductActive(true);
  }

  function startEditProduct(p: ProductDto) {
    setEditingProductId(p.id);
    setProductName(p.name);
    setProductPrice(String(p.priceLkr));
    setProductDesc(p.description);
    setProductImageUrl(p.imageUrl || '');
    setProductVariantDrafts(
      (p.variantGroups || []).map((g) => ({
        label: g.label,
        optionsText: g.options.join(', '),
      })),
    );
    setProductActive(p.isActive);
  }

  function addVariantDraft(presetLabel = '', presetOptions = '') {
    setProductVariantDrafts((prev) => {
      if (prev.length >= 10) return prev;
      return [...prev, { label: presetLabel, optionsText: presetOptions }];
    });
  }

  async function handleProductImageFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      onToast('Please upload a JPG, PNG, or WebP image.', 'error');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      onToast('Image must be 4 MB or smaller.', 'error');
      return;
    }

    setProductUploading(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const res = await apiClient.uploadProductImage({
        mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
        dataBase64,
      });
      setProductImageUrl(res.data.imageUrl);
      onToast('Product image uploaded successfully', 'success');
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Product image upload failed', 'error');
    } finally {
      setProductUploading(false);
    }
  }

  async function handleSaveProduct(e: FormEvent) {
    e.preventDefault();
    const numericPrice = Number(productPrice);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      onToast('Please enter a valid price in LKR.', 'error');
      return;
    }

    const variantGroups: ProductVariantGroupDto[] = [];
    for (const draft of productVariantDrafts) {
      const label = draft.label.trim();
      const options = parseVariantOptions(draft.optionsText);
      if (!label && options.length === 0) continue;
      if (!label) {
        onToast('Please enter a type name (e.g. Size or Colour) for each variant row.', 'error');
        return;
      }
      if (options.length === 0) {
        onToast(`Please add at least one option for "${label}" (comma-separated).`, 'error');
        return;
      }
      variantGroups.push({ label, options });
    }

    setProductBusy(true);
    try {
      if (editingProductId) {
        const res = await apiClient.updateProduct(editingProductId, {
          name: productName.trim(),
          description: productDesc.trim(),
          priceLkr: numericPrice,
          imageUrl: productImageUrl.trim() || null,
          variantGroups,
          isActive: productActive,
        });
        setProducts((prev) => prev.map((p) => (p.id === editingProductId ? res.data.product : p)));
        onToast('Product updated', 'success');
      } else {
        const res = await apiClient.createProduct({
          name: productName.trim(),
          description: productDesc.trim(),
          priceLkr: numericPrice,
          imageUrl: productImageUrl.trim() || null,
          variantGroups,
          isActive: productActive,
        });
        setProducts((prev) => [res.data.product, ...prev]);
        onToast('Product added to shop catalog', 'success');
      }
      resetProductForm();
      onCatalogUpdated();
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Could not save product', 'error');
    } finally {
      setProductBusy(false);
    }
  }

  async function handleToggleProductActive(product: ProductDto) {
    try {
      const res = await apiClient.updateProduct(product.id, { isActive: !product.isActive });
      setProducts((prev) => prev.map((p) => (p.id === product.id ? res.data.product : p)));
      onCatalogUpdated();
      onToast(res.data.product.isActive ? 'Product set to Active' : 'Product set to Inactive', 'info');
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Could not update product status', 'error');
    }
  }

  async function handleDeleteProduct(product: ProductDto) {
    try {
      await apiClient.deleteProduct(product.id);
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      if (editingProductId === product.id) resetProductForm();
      onCatalogUpdated();
      onToast('Product deleted', 'info');
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Could not delete product', 'error');
    }
  }

  // -------------------------------------------------------------------------
  // Event Actions (admin only)
  // -------------------------------------------------------------------------
  function resetEventForm() {
    setEditingEventId(null);
    setEventTitle('');
    setEventCategory('Moot Court');
    setEventStatus('UPCOMING');
    setEventDate('2027-01-20');
    setEventTimeLabel('09:00 AM – 01:00 PM');
    setEventVenue('');
    setEventCapacity('150');
    setEventDesc('');
    setEventImageUrl('');
    setEventRegistrationUrl('');
    setEventPublished(true);
  }

  function startEditEvent(evt: EventDto) {
    setEditingEventId(evt.id);
    setEventTitle(evt.title);
    setEventCategory((evt.category as EventDto['category'] as 'Moot Court' | 'Seminars' | 'Socials' | 'AGM') || 'Moot Court');
    setEventStatus((evt.status as 'UPCOMING' | 'COMPLETED' | 'CANCELLED') || 'UPCOMING');
    setEventDate(evt.eventDate || (evt.eventDateIso ? evt.eventDateIso.slice(0, 10) : '2027-01-20'));
    setEventTimeLabel(evt.timeLabel);
    setEventVenue(evt.venue);
    setEventCapacity(String(evt.capacity));
    setEventDesc(evt.description);
    setEventImageUrl(evt.imageUrl || '');
    setEventRegistrationUrl(evt.registrationUrl || '');
    setEventPublished(evt.isPublished !== false);
  }

  async function handleEventImageFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      onToast('Please upload a JPG, PNG, or WebP event image.', 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      onToast('Event image must be 10 MB or smaller.', 'error');
      return;
    }

    setEventUploading(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const res = await apiClient.uploadEventImage({
        mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
        dataBase64,
      });
      setEventImageUrl(res.data.imageUrl);
      onToast('Event picture uploaded successfully', 'success');
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Event image upload failed', 'error');
    } finally {
      setEventUploading(false);
    }
  }

  async function handleSaveEvent(e: FormEvent) {
    e.preventDefault();
    const cap = Number(eventCapacity);
    if (!Number.isInteger(cap) || cap <= 0) {
      onToast('Please enter a valid seat capacity.', 'error');
      return;
    }
    const trimmedRegUrl = eventRegistrationUrl.trim();
    if (trimmedRegUrl && !/^https?:\/\/.+/i.test(trimmedRegUrl)) {
      onToast('Registration link must start with https:// or http://', 'error');
      return;
    }
    setEventBusy(true);
    try {
      if (editingEventId) {
        const res = await apiClient.updateEvent(editingEventId, {
          title: eventTitle.trim(),
          description: eventDesc.trim(),
          category: eventCategory,
          status: eventStatus,
          eventDate,
          timeLabel: eventTimeLabel.trim(),
          venue: eventVenue.trim(),
          capacity: cap,
          imageUrl: eventImageUrl.trim() || null,
          registrationUrl: trimmedRegUrl || null,
          isPublished: eventPublished,
        });
        setEventsList((prev) => prev.map((ev) => (ev.id === editingEventId ? res.data.event : ev)));
        onToast('Event updated', 'success');
      } else {
        const res = await apiClient.createEvent({
          title: eventTitle.trim(),
          description: eventDesc.trim(),
          category: eventCategory,
          status: eventStatus,
          eventDate,
          timeLabel: eventTimeLabel.trim(),
          venue: eventVenue.trim(),
          capacity: cap,
          imageUrl: eventImageUrl.trim() || null,
          registrationUrl: trimmedRegUrl || null,
          isPublished: eventPublished,
        });
        setEventsList((prev) => [...prev, res.data.event]);
        onToast(eventPublished ? 'Event published to calendar' : 'Event saved as draft', 'success');
      }
      resetEventForm();
      onCatalogUpdated();
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Could not save event', 'error');
    } finally {
      setEventBusy(false);
    }
  }

  async function handleToggleEventPublish(evt: EventDto) {
    try {
      const nextPublished = !(evt.isPublished !== false);
      const res = await apiClient.updateEvent(evt.id, { isPublished: nextPublished });
      setEventsList((prev) => prev.map((ev) => (ev.id === evt.id ? res.data.event : ev)));
      onCatalogUpdated();
      onToast(res.data.event.isPublished ? 'Event published' : 'Event unpublished (hidden from public)', 'info');
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Could not update event visibility', 'error');
    }
  }

  async function handleDeleteEvent(evt: EventDto) {
    try {
      await apiClient.deleteEvent(evt.id);
      setEventsList((prev) => prev.filter((ev) => ev.id !== evt.id));
      if (editingEventId === evt.id) resetEventForm();
      onCatalogUpdated();
      onToast('Event deleted', 'info');
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Could not delete event', 'error');
    }
  }

  // -------------------------------------------------------------------------
  // Official Notice Actions (admin only)
  // -------------------------------------------------------------------------
  function resetNoticeForm() {
    setEditingNoticeId(null);
    setNoticeTitle('');
    setNoticeCategory('NOTICE');
    setNoticeBody('');
    setNoticeImageUrl('');
    setNoticePublished(true);
  }

  function startEditNotice(n: NoticeDto) {
    setEditingNoticeId(n.id);
    setNoticeTitle(n.title);
    setNoticeCategory((n.category as 'NOTICE' | 'CIRCULAR' | 'ELECTION' | 'WELFARE' | 'EXAM') || 'NOTICE');
    setNoticeBody(n.body);
    setNoticeImageUrl(n.imageUrl || '');
    setNoticePublished(n.isPublished !== false);
  }

  async function handleNoticeImageFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      onToast('Please upload a JPG, PNG, or WebP notice image.', 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      onToast('Notice image must be 10 MB or smaller.', 'error');
      return;
    }

    setNoticeUploading(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const res = await apiClient.uploadNoticeImage({
        mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
        dataBase64,
      });
      setNoticeImageUrl(res.data.imageUrl);
      onToast('Official notice image uploaded successfully', 'success');
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Notice image upload failed', 'error');
    } finally {
      setNoticeUploading(false);
    }
  }

  async function handleSaveNotice(e: FormEvent) {
    e.preventDefault();
    setNoticeBusy(true);
    try {
      if (editingNoticeId) {
        const res = await apiClient.updateNotice(editingNoticeId, {
          title: noticeTitle.trim(),
          body: noticeBody.trim(),
          category: noticeCategory,
          imageUrl: noticeImageUrl.trim() || null,
          isPublished: noticePublished,
        });
        setNoticesList((prev) => prev.map((n) => (n.id === editingNoticeId ? res.data.notice : n)));
        onToast('Official notice updated', 'success');
      } else {
        const res = await apiClient.createNotice({
          title: noticeTitle.trim(),
          body: noticeBody.trim(),
          category: noticeCategory,
          imageUrl: noticeImageUrl.trim() || null,
          isPublished: noticePublished,
        });
        setNoticesList((prev) => [res.data.notice, ...prev]);
        onToast(noticePublished ? 'Notice published to Home page' : 'Notice saved as draft', 'success');
      }
      resetNoticeForm();
      onCatalogUpdated();
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Could not save notice', 'error');
    } finally {
      setNoticeBusy(false);
    }
  }

  async function handleToggleNoticePublish(n: NoticeDto) {
    try {
      const res = await apiClient.updateNotice(n.id, { isPublished: !(n.isPublished !== false) });
      setNoticesList((prev) => prev.map((item) => (item.id === n.id ? res.data.notice : item)));
      onCatalogUpdated();
      onToast(res.data.notice.isPublished ? 'Notice published' : 'Notice unpublished', 'info');
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Could not update notice status', 'error');
    }
  }

  async function handleDeleteNotice(n: NoticeDto) {
    try {
      await apiClient.deleteNotice(n.id);
      setNoticesList((prev) => prev.filter((item) => item.id !== n.id));
      if (editingNoticeId === n.id) resetNoticeForm();
      onCatalogUpdated();
      onToast('Notice deleted', 'info');
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Could not delete notice', 'error');
    }
  }

  // -------------------------------------------------------------------------
  // Publication Actions (admin & editor)
  // -------------------------------------------------------------------------
  function resetPubForm() {
    setEditingPubId(null);
    setPubTitle('');
    setPubCategory('Law Reviews');
    setPubAuthor('');
    setPubReadTime('10 min read');
    setPubDateLabel('Dec 2026');
    setPubExcerpt('');
    setPubImageUrl('');
    setPubPdfUrl('');
    setPubPdfFileName('');
    setPubPublished(true);
    setPubFeatured(false);
  }

  function startEditPub(p: PublicationDto) {
    setEditingPubId(p.id);
    setPubTitle(p.title);
    setPubCategory(p.category === 'Union Notes' ? 'Union Notes' : 'Law Reviews');
    setPubAuthor(p.authorName);
    setPubReadTime(p.readTime);
    setPubDateLabel(p.publishedLabel);
    setPubExcerpt(p.excerpt);
    setPubImageUrl(p.imageUrl || '');
    setPubPdfUrl(p.pdfUrl || '');
    setPubPdfFileName(p.pdfUrl ? p.pdfUrl.split('/').pop() || 'Attached PDF' : '');
    setPubPublished(p.isPublished !== false);
    setPubFeatured(Boolean(p.isFeatured));
  }

  async function handlePubImageFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      onToast('Please upload a JPG, PNG, or WebP cover image.', 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      onToast('Cover image must be 10 MB or smaller.', 'error');
      return;
    }

    setPubImageUploading(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const res = await apiClient.uploadPublicationImage({
        mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
        dataBase64,
      });
      setPubImageUrl(res.data.imageUrl);
      onToast('Publication cover image uploaded', 'success');
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Cover image upload failed', 'error');
    } finally {
      setPubImageUploading(false);
    }
  }

  async function handlePubPdfFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      onToast('Please select a valid PDF file (.pdf).', 'error');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      onToast('PDF file must be 20 MB or smaller.', 'error');
      return;
    }

    setPubPdfUploading(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const res = await apiClient.uploadPublicationPdf({
        mimeType: 'application/pdf',
        dataBase64,
      });
      setPubPdfUrl(res.data.pdfUrl);
      setPubPdfFileName(file.name);
      onToast('Publication PDF uploaded successfully', 'success');
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'PDF upload failed', 'error');
    } finally {
      setPubPdfUploading(false);
    }
  }

  async function handleSavePub(e: FormEvent) {
    e.preventDefault();
    setPubBusy(true);
    try {
      if (editingPubId) {
        const res = await apiClient.updatePublication(editingPubId, {
          title: pubTitle.trim(),
          category: pubCategory,
          excerpt: pubExcerpt.trim(),
          authorName: pubAuthor.trim(),
          readTime: pubReadTime.trim(),
          publishedLabel: pubDateLabel.trim(),
          imageUrl: pubImageUrl.trim() || null,
          pdfUrl: pubPdfUrl.trim() || null,
          isPublished: pubPublished,
          isFeatured: pubFeatured,
        });
        setPublicationsList((prev) =>
          prev.map((p) =>
            p.id === editingPubId
              ? res.data.publication
              : pubFeatured
                ? { ...p, isFeatured: false }
                : p,
          ),
        );
        onToast('Publication updated', 'success');
      } else {
        const res = await apiClient.createPublication({
          title: pubTitle.trim(),
          category: pubCategory,
          excerpt: pubExcerpt.trim(),
          authorName: pubAuthor.trim(),
          readTime: pubReadTime.trim(),
          publishedLabel: pubDateLabel.trim(),
          imageUrl: pubImageUrl.trim() || null,
          pdfUrl: pubPdfUrl.trim() || null,
          isPublished: pubPublished,
          isFeatured: pubFeatured,
        });
        setPublicationsList((prev) => [
          res.data.publication,
          ...(pubFeatured ? prev.map((p) => ({ ...p, isFeatured: false })) : prev),
        ]);
        onToast(pubPublished ? 'Publication published' : 'Publication saved as draft', 'success');
      }
      resetPubForm();
      onCatalogUpdated();
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Could not save publication', 'error');
    } finally {
      setPubBusy(false);
    }
  }

  async function handleTogglePubPublish(p: PublicationDto) {
    try {
      const res = await apiClient.updatePublication(p.id, { isPublished: !(p.isPublished !== false) });
      setPublicationsList((prev) => prev.map((item) => (item.id === p.id ? res.data.publication : item)));
      onCatalogUpdated();
      onToast(res.data.publication.isPublished ? 'Publication published' : 'Publication unpublished', 'info');
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Could not update publication status', 'error');
    }
  }

  async function handleTogglePubFeatured(p: PublicationDto) {
    try {
      const nextFeatured = !Boolean(p.isFeatured);
      const res = await apiClient.updatePublication(p.id, { isFeatured: nextFeatured });
      setPublicationsList((prev) =>
        prev.map((item) =>
          item.id === p.id
            ? res.data.publication
            : nextFeatured
              ? { ...item, isFeatured: false }
              : item,
        ),
      );
      onCatalogUpdated();
      onToast(
        nextFeatured
          ? `"${p.title}" is now the Featured Publication`
          : `"${p.title}" removed from Featured card`,
        nextFeatured ? 'success' : 'info',
      );
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Could not update featured status', 'error');
    }
  }

  async function handleDeletePub(p: PublicationDto) {
    try {
      await apiClient.deletePublication(p.id);
      setPublicationsList((prev) => prev.filter((item) => item.id !== p.id));
      if (editingPubId === p.id) resetPubForm();
      onCatalogUpdated();
      onToast('Publication deleted', 'info');
    } catch (err) {
      const handled = await handleAuthFailure(err);
      if (!handled) onToast(err instanceof Error ? err.message : 'Could not delete publication', 'error');
    }
  }

  // -------------------------------------------------------------------------
  // Render Gate: Loading / Unauthenticated / Access Denied
  // -------------------------------------------------------------------------
  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-md w-full text-center space-y-3 shadow-sm">
          <div className="w-10 h-10 rounded-full border-2 border-[#8B0000] border-t-transparent animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-800">Verifying staff credentials...</p>
        </div>
      </div>
    );
  }

  if (!staff) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-5 sm:p-8 shadow-sm space-y-5 sm:space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/assets/aistudio/lsu_logo_87905a4d.jfif"
                alt="Law Students' Union of Sri Lanka Crest"
                className="w-10 h-10 sm:w-11 sm:h-11 object-contain rounded-full border border-slate-200 bg-white p-0.5 shrink-0"
              />
              <div className="min-w-0">
                <h1 className="font-serif text-lg sm:text-xl font-bold text-slate-900">Staff Console</h1>
                <p className="text-xs text-slate-500 truncate">Law Students&apos; Union of Sri Lanka</p>
              </div>
            </div>
            <Lock className="w-5 h-5 text-[#8B0000] shrink-0" />
          </div>

          {accessDeniedMessage && (
            <div
              role="alert"
              className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-start gap-3 text-xs text-[#8B0000]"
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="font-medium leading-relaxed">{accessDeniedMessage}</div>
            </div>
          )}

          <div className="space-y-3">
            <p className="text-xs text-slate-600 leading-relaxed">
              No username or password required. Sign in with Google using an email address authorized by the Root Administrator to open your assigned role workspace.
            </p>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={signInBusy}
              className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-lsu-gradient text-white text-sm font-semibold shadow-sm hover:opacity-95 disabled:opacity-60 transition flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{signInBusy ? 'Verifying Email...' : 'Continue with Google'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onExitAdmin}
            className="w-full min-h-[44px] py-2 px-4 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 text-xs font-semibold transition flex items-center justify-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Return to Public Website
          </button>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Authenticated Role-Scoped Dashboard
  // -------------------------------------------------------------------------
  return (
    <div className="min-h-screen bg-[#FAFAFA] text-slate-900 flex flex-col">
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <img
              src="/assets/aistudio/lsu_logo_87905a4d.jfif"
              alt="LSU Crest"
              className="w-8 h-8 sm:w-9 sm:h-9 object-contain rounded-full border border-slate-200 bg-white shrink-0"
            />
            <div className="min-w-0">
              <div className="font-serif font-bold text-sm sm:text-base text-slate-900 truncate">
                Law Students&apos; Union of Sri Lanka
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {staff.name} · {staff.email}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <span className="hidden md:inline-flex items-center px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 text-[11px] font-bold uppercase tracking-wider text-[#8B0000]">
              {staff.role.replace('_', ' ')}
            </span>
            <button
              type="button"
              onClick={onExitAdmin}
              aria-label="Return to Public Site"
              className="min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Public Site</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        {/* Role-Scoped Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 border-t border-slate-100 flex gap-1.5 sm:gap-2 py-2 overflow-x-auto no-scrollbar">
          {allowedTabs.includes('staff') && (
            <button
              type="button"
              onClick={() => setActiveTab('staff')}
              className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                activeTab === 'staff'
                  ? 'bg-[#8B0000] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Staff Users
            </button>
          )}
          {allowedTabs.includes('articles') && (
            <button
              type="button"
              onClick={() => setActiveTab('articles')}
              className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                activeTab === 'articles'
                  ? 'bg-[#8B0000] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Newspaper className="w-3.5 h-3.5" />
              News Articles
            </button>
          )}
          {allowedTabs.includes('products') && (
            <button
              type="button"
              onClick={() => setActiveTab('products')}
              className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                activeTab === 'products'
                  ? 'bg-[#8B0000] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              Shop Products
            </button>
          )}
          {allowedTabs.includes('orders') && (
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                activeTab === 'orders'
                  ? 'bg-[#8B0000] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              Orders & Payments
              {ordersList.filter((o) => o.status === 'PENDING_PAYMENT').length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                  {ordersList.filter((o) => o.status === 'PENDING_PAYMENT').length}
                </span>
              )}
            </button>
          )}
          {allowedTabs.includes('events') && (

            <button
              type="button"
              onClick={() => setActiveTab('events')}
              className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                activeTab === 'events'
                  ? 'bg-[#8B0000] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              Events
            </button>
          )}
          {allowedTabs.includes('notices') && (
            <button
              type="button"
              onClick={() => setActiveTab('notices')}
              className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                activeTab === 'notices'
                  ? 'bg-[#8B0000] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Megaphone className="w-3.5 h-3.5" />
              Notices
            </button>
          )}
          {allowedTabs.includes('publications') && (
            <button
              type="button"
              onClick={() => setActiveTab('publications')}
              className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                activeTab === 'publications'
                  ? 'bg-[#8B0000] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Publications
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6 sm:space-y-8">
        {/* TAB 1: STAFF USERS (admin only) */}
        {activeTab === 'staff' && staff.role === 'admin' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            <section className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-5">
              <div>
                <h2 className="font-serif text-xl font-bold text-slate-900">Grant Role Access</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Assign a role directly to any email address — no username or password needed. Access activates automatically when that email signs in.
                </p>
              </div>
              <form onSubmit={handleCreateStaff} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={newStaffEmail}
                    onChange={(e) => setNewStaffEmail(e.target.value)}
                    placeholder="member@sllc.ac.lk"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name (Optional)</label>
                  <input
                    type="text"
                    value={newStaffName}
                    onChange={(e) => setNewStaffName(e.target.value)}
                    placeholder="Auto-filled from email if blank"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Assigned Role</label>
                  <select
                    value={newStaffRole}
                    onChange={(e) => setNewStaffRole(e.target.value as StaffRole)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                  >
                    <option value="editor">Editor (News Articles)</option>
                    <option value="shop_owner">Shop Owner (Products &amp; Orders)</option>
                    <option value="admin">Admin (Full Access)</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={staffBusy}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-lsu-gradient text-white text-xs font-semibold shadow-sm disabled:opacity-60 inline-flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  {staffBusy ? 'Granting Access...' : 'Grant Email Access'}
                </button>
              </form>
            </section>

            <section className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-serif text-xl font-bold text-slate-900">Authorized Emails &amp; Roles</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {staffList.length} authorized email{staffList.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {staffList.map((member) => {
                  const isSelf = member.id === staff.id || member.email === staff.email;
                  const isRoot = member.email.toLowerCase() === ROOT_ADMIN_EMAIL;
                  const isLocked = isSelf || isRoot;
                  return (
                    <div key={member.id} className="py-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm text-slate-900">{member.name}</span>
                            {isRoot && (
                              <span className="px-2 py-0.5 rounded bg-[#8B0000]/10 text-[#8B0000] text-[10px] font-bold uppercase tracking-wider">
                                Root Admin
                              </span>
                            )}
                            {isSelf && !isRoot && (
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase tracking-wider">
                                You
                              </span>
                            )}
                            {member.isBlocked ? (
                              <span className="px-2 py-0.5 rounded bg-red-100 text-[#8B0000] text-[10px] font-bold uppercase tracking-wider">
                                Revoked
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase tracking-wider">
                                Active
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 truncate">{member.email}</div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            aria-label={`Role for ${member.email}`}
                            value={member.role}
                            disabled={isLocked}
                            onChange={(e) => handleUpdateStaffRole(member, e.target.value as StaffRole)}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium bg-white disabled:bg-slate-100 disabled:text-slate-400"
                          >
                            <option value="admin">{ROLE_LABELS.admin}</option>
                            <option value="shop_owner">{ROLE_LABELS.shop_owner}</option>
                            <option value="editor">{ROLE_LABELS.editor}</option>
                          </select>

                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() => handleToggleStaffBlock(member)}
                            title={
                              isRoot
                                ? 'Root Admin cannot be revoked'
                                : isSelf
                                  ? 'You cannot revoke your own account'
                                  : member.isBlocked
                                    ? 'Restore access'
                                    : 'Revoke access'
                            }
                            className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition disabled:opacity-40 disabled:cursor-not-allowed ${
                              member.isBlocked
                                ? 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                                : 'border-red-200 text-[#8B0000] hover:bg-red-50'
                            }`}
                          >
                            {member.isBlocked ? <UserCheck className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                            {member.isBlocked ? 'Restore' : 'Revoke'}
                          </button>

                          {!isLocked && (
                            <button
                              type="button"
                              onClick={() => handleDeleteStaff(member)}
                              aria-label={`Remove ${member.email}`}
                              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-red-700 hover:bg-red-50 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: NEWS ARTICLES (admin & editor) */}
        {activeTab === 'articles' && (staff.role === 'admin' || staff.role === 'editor') && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-xl font-bold text-slate-900">
                  {editingArticleId ? 'Edit News Article' : 'Create News Article'}
                </h2>
                {editingArticleId && (
                  <button
                    type="button"
                    onClick={resetArticleForm}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveArticle} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Headline / Title</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={articleTitle}
                    onChange={(e) => setArticleTitle(e.target.value)}
                    placeholder="Supreme Court Moot Finals Announced"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Slug (optional, auto-generated if empty)
                  </label>
                  <input
                    type="text"
                    value={articleSlug}
                    onChange={(e) => setArticleSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                    placeholder="supreme-court-moot-finals-2026"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Article Image</label>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      value={articleImageUrl}
                      onChange={(e) => setArticleImageUrl(e.target.value)}
                      placeholder="/uploads/... or https://..."
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                    />
                    <label className="cursor-pointer inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{articleUploading ? 'Uploading...' : 'Upload'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleArticleImageFile}
                        disabled={articleUploading}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  {articleImageUrl && (
                    <img
                      src={articleImageUrl}
                      alt="Article cover preview"
                      className="mt-2 h-28 w-full object-cover rounded-xl border border-slate-200"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Article Body</label>
                  <textarea
                    required
                    minLength={10}
                    rows={6}
                    value={articleContent}
                    onChange={(e) => setArticleContent(e.target.value)}
                    placeholder="Write the full news article for public visitors..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={articlePublished}
                    onChange={(e) => setArticlePublished(e.target.checked)}
                    className="rounded border-slate-300 text-[#8B0000]"
                  />
                  Published (visible to public visitors)
                </label>

                <button
                  type="submit"
                  disabled={articleBusy || articleUploading}
                  className="w-full py-2.5 px-4 rounded-xl bg-lsu-gradient text-white text-xs font-semibold shadow-sm disabled:opacity-60"
                >
                  {articleBusy
                    ? 'Saving...'
                    : editingArticleId
                      ? 'Save Article Changes'
                      : articlePublished
                        ? 'Publish Article'
                        : 'Save Draft'}
                </button>
              </form>
            </section>

            <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4">
              <div>
                <h2 className="font-serif text-xl font-bold text-slate-900">News Articles ({articles.length})</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Only published articles are visible on the public website.
                </p>
              </div>

              <div className="space-y-4">
                {articles.map((article) => (
                  <div
                    key={article.id}
                    className="p-3.5 sm:p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row gap-3.5 sm:gap-4 justify-between"
                  >
                    <div className="flex gap-3.5 sm:gap-4 min-w-0">
                      {article.imageUrl ? (
                        <img
                          src={article.imageUrl}
                          alt={article.title}
                          className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                          <Newspaper className="w-6 h-6" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          {article.isPublished ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase tracking-wider">
                              <CheckCircle2 className="w-3 h-3" /> Published
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold uppercase tracking-wider">
                              Draft
                            </span>
                          )}
                          <span className="font-mono text-[11px] text-slate-400 truncate">/{article.slug}</span>
                        </div>
                        <h3 className="font-bold text-sm text-slate-900 leading-snug">{article.title}</h3>
                        <p className="text-xs text-slate-500 line-clamp-2 mt-1">{article.content}</p>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-end gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleArticlePublish(article)}
                        className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {article.isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        {article.isPublished ? 'Unpublish' : 'Publish'}
                      </button>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEditArticle(article)}
                          aria-label={`Edit ${article.title}`}
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteArticle(article)}
                          aria-label={`Delete ${article.title}`}
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: SHOP PRODUCTS (admin & shop_owner) */}
        {activeTab === 'products' && (staff.role === 'admin' || staff.role === 'shop_owner') && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-xl font-bold text-slate-900">
                  {editingProductId ? 'Edit Shop Product' : 'Add Shop Product'}
                </h2>
                {editingProductId && (
                  <button
                    type="button"
                    onClick={resetProductForm}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveProduct} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Product Name</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder="LSU Official Crimson Hoodie"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Price (LKR)</label>
                  <input
                    type="number"
                    required
                    min={1}
                    step="1"
                    value={productPrice}
                    onChange={(e) => setProductPrice(e.target.value)}
                    placeholder="4800"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Product Image</label>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      value={productImageUrl}
                      onChange={(e) => setProductImageUrl(e.target.value)}
                      placeholder="/uploads/... or https://..."
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                    />
                    <label className="cursor-pointer inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{productUploading ? 'Uploading...' : 'Upload'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleProductImageFile}
                        disabled={productUploading}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  {productImageUrl && (
                    <img
                      src={productImageUrl}
                      alt="Product preview"
                      className="mt-2 h-28 w-full object-cover rounded-xl border border-slate-200"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                  <textarea
                    required
                    minLength={2}
                    rows={4}
                    value={productDesc}
                    onChange={(e) => setProductDesc(e.target.value)}
                    placeholder="Fabric weight, sizing, and union crest details..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                  />
                </div>

                <div className="space-y-2.5 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-800">
                        Product Types / Variants (Optional)
                      </label>
                      <p className="text-[11px] text-slate-500">
                        Add options like Size or Colour (comma-separated values).
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => addVariantDraft('Size', 'XS, S, M, L, XL, XXL')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#8B0000]/40 hover:text-[#8B0000] text-[11px] font-semibold text-slate-700 transition"
                    >
                      <Plus className="w-3 h-3" /> Size
                    </button>
                    <button
                      type="button"
                      onClick={() => addVariantDraft('Colour', 'Crimson, Black, White')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#8B0000]/40 hover:text-[#8B0000] text-[11px] font-semibold text-slate-700 transition"
                    >
                      <Plus className="w-3 h-3" /> Colour
                    </button>
                    <button
                      type="button"
                      onClick={() => addVariantDraft('', '')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#8B0000]/40 hover:text-[#8B0000] text-[11px] font-semibold text-slate-700 transition"
                    >
                      <Plus className="w-3 h-3" /> Custom Type
                    </button>
                  </div>

                  {productVariantDrafts.length > 0 && (
                    <div className="space-y-2.5 pt-1">
                      {productVariantDrafts.map((draft, idx) => {
                        const parsed = parseVariantOptions(draft.optionsText);
                        return (
                          <div key={idx} className="bg-white rounded-xl border border-slate-200 p-2.5 space-y-2">
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={draft.label}
                                onChange={(e) =>
                                  setProductVariantDrafts((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item)),
                                  )
                                }
                                placeholder="Type (e.g. Size, Colour)"
                                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setProductVariantDrafts((prev) => prev.filter((_, i) => i !== idx))
                                }
                                aria-label="Remove product type"
                                className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:text-red-700 hover:bg-red-50 transition shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <input
                              type="text"
                              value={draft.optionsText}
                              onChange={(e) =>
                                setProductVariantDrafts((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, optionsText: e.target.value } : item,
                                  ),
                                )
                              }
                              placeholder="Options separated by commas (e.g. S, M, L, XL)"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                            />
                            {parsed.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {parsed.map((opt) => (
                                  <span
                                    key={opt}
                                    className="px-2 py-0.5 rounded bg-red-50 text-[#8B0000] text-[10px] font-semibold"
                                  >
                                    {opt}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={productActive}
                    onChange={(e) => setProductActive(e.target.checked)}
                    className="rounded border-slate-300 text-[#8B0000]"
                  />
                  Active (visible in public LSU Shop)
                </label>

                <button
                  type="submit"
                  disabled={productBusy || productUploading}
                  className="w-full py-2.5 px-4 rounded-xl bg-lsu-gradient text-white text-xs font-semibold shadow-sm disabled:opacity-60"
                >
                  {productBusy ? 'Saving...' : editingProductId ? 'Save Product Changes' : 'Create Product'}
                </button>
              </form>
            </section>

            <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4">
              <div>
                <h2 className="font-serif text-xl font-bold text-slate-900">Shop Products ({products.length})</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Only active products appear on the public LSU Shop page.
                </p>
              </div>

              <div className="space-y-4">
                {products.map((product) => (
                  <div
                    key={product.id}
                    className="p-3.5 sm:p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row gap-3.5 sm:gap-4 justify-between"
                  >
                    <div className="flex gap-3.5 sm:gap-4 min-w-0">
                      {product.imageUrl ? (
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-red-50 border border-red-100 flex items-center justify-center font-serif font-bold text-sm text-[#8B0000] shrink-0">
                          LSU
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          {product.isActive ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase tracking-wider">
                              Active
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold uppercase tracking-wider">
                              Inactive
                            </span>
                          )}
                          <span className="font-mono text-xs font-bold text-[#8B0000] tabular-nums">
                            Rs. {product.priceLkr.toLocaleString()}
                          </span>
                        </div>
                        <h3 className="font-bold text-sm text-slate-900">{product.name}</h3>
                        <p className="text-xs text-slate-500 line-clamp-2 mt-1">{product.description}</p>
                        {product.variantGroups && product.variantGroups.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {product.variantGroups.map((vg) => (
                              <span
                                key={vg.label}
                                className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold"
                              >
                                {vg.label}: {vg.options.join(' / ')}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-end gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleProductActive(product)}
                        className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {product.isActive ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        {product.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEditProduct(product)}
                          aria-label={`Edit ${product.name}`}
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(product)}
                          aria-label={`Delete ${product.name}`}
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB: ORDERS & PAYHERE PAYMENTS (admin & shop_owner) */}
        {activeTab === 'orders' && (staff.role === 'admin' || staff.role === 'shop_owner') && (
          <div className="space-y-5 sm:space-y-6">
            {/* Top KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">Total Orders</p>
                  <p className="text-xl sm:text-2xl font-bold font-serif text-slate-900 mt-1">{ordersList.length}</p>
                </div>
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 shrink-0">
                  <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] sm:text-xs font-semibold text-emerald-600 uppercase tracking-wider truncate">Completed</p>
                  <p className="text-xl sm:text-2xl font-bold font-serif text-emerald-800 mt-1">
                    {ordersList.filter((o) => o.status === 'COMPLETED').length}
                  </p>
                </div>
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600 shrink-0">
                  <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] sm:text-xs font-semibold text-amber-600 uppercase tracking-wider truncate">Pending</p>
                  <p className="text-xl sm:text-2xl font-bold font-serif text-amber-800 mt-1">
                    {ordersList.filter((o) => o.status === 'PENDING_PAYMENT').length}
                  </p>
                </div>
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600 shrink-0">
                  <CreditCard className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] sm:text-xs font-semibold text-[#8B0000] uppercase tracking-wider truncate">Revenue</p>
                  <p className="text-base sm:text-2xl font-bold font-mono text-[#8B0000] mt-1 tabular-nums truncate">
                    Rs.{' '}
                    {ordersList
                      .filter((o) => o.status === 'COMPLETED')
                      .reduce((sum, o) => sum + o.totalAmountLkr, 0)
                      .toLocaleString()}
                  </p>
                </div>
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-red-50 flex items-center justify-center text-[#8B0000] shrink-0">
                  <FileText className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
              </div>
            </div>

            {/* Orders Management Container */}
            <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <h2 className="font-serif text-lg sm:text-xl font-bold text-slate-900">
                    Customer Orders &amp; Bank Slip Verification
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Orders with verified buyer records (Full Name, Institution, Reg No, NIC, WhatsApp, Address).
                  </p>
                  <div className="mt-2 inline-flex flex-wrap items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-[11px] font-mono">
                    <span className="text-amber-400 font-bold uppercase tracking-wider text-[10px]">Merchant Settlement:</span>
                    <span>Bank Of Ceylon (A/C: 0078713563)</span>
                  </div>
                </div>


                {/* Filters */}
                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
                  <div className="relative flex-1 sm:flex-none">
                    <input
                      type="text"
                      placeholder="Search orders, buyer, NIC..."
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      className="w-full sm:w-56 min-h-[40px] pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#8B0000]/20"
                    />
                    <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3" />
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={orderStatusFilter}
                      onChange={(e) => setOrderStatusFilter(e.target.value as 'ALL' | OrderPaymentStatus)}
                      className="flex-1 sm:flex-none min-h-[40px] px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white font-medium text-slate-700 focus:outline-none"
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="COMPLETED">Completed</option>
                      <option value="PENDING_PAYMENT">Pending Payment</option>
                      <option value="FAILED">Failed</option>
                      <option value="CANCELLED">Cancelled</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => void loadTabData('orders', staff)}
                      disabled={ordersBusy}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50 shrink-0"
                    >
                      {ordersBusy ? 'Refreshing...' : 'Refresh'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Mobile & Tablet Order Cards (< lg) */}
              {(() => {
                const filteredOrders = ordersList.filter((o) => {
                  if (orderStatusFilter !== 'ALL' && o.status !== orderStatusFilter) return false;
                  if (!orderSearch.trim()) return true;
                  const q = orderSearch.toLowerCase();
                  return (
                    o.orderNumber.toLowerCase().includes(q) ||
                    o.buyer.fullName.toLowerCase().includes(q) ||
                    o.buyer.institutionName.toLowerCase().includes(q) ||
                    o.buyer.collegeRegNo.toLowerCase().includes(q) ||
                    o.buyer.nationalId.toLowerCase().includes(q) ||
                    o.buyer.contactNumber.toLowerCase().includes(q) ||
                    (o.payherePaymentId && o.payherePaymentId.toLowerCase().includes(q))
                  );
                });

                if (filteredOrders.length === 0) {
                  return (
                    <div className="py-12 text-center text-slate-400">
                      <ShoppingBag className="w-10 h-10 mx-auto mb-2 opacity-30" />
                      <p className="font-medium text-xs text-slate-500">No orders found matching the filter.</p>
                    </div>
                  );
                }

                return (
                  <>
                    <div className="lg:hidden divide-y divide-slate-100">
                      {filteredOrders.map((order) => (
                        <div key={order.id} className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-mono text-xs font-bold text-slate-900 block">
                                {order.orderNumber}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {new Date(order.createdAt).toLocaleDateString()}{' '}
                                {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                            <span className="font-mono text-sm font-bold text-[#8B0000] tabular-nums shrink-0">
                              Rs. {order.totalAmountLkr.toLocaleString()}.00
                            </span>
                          </div>

                          <div className="space-y-1">
                            <p className="text-xs font-bold text-slate-900">{order.buyer.fullName}</p>
                            <p className="text-[11px] text-slate-600">{order.buyer.institutionName}</p>
                            <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-500 font-mono pt-0.5">
                              <span className="bg-slate-100 px-1.5 py-0.5 rounded">Reg: {order.buyer.collegeRegNo}</span>
                              <span className="bg-slate-100 px-1.5 py-0.5 rounded">NIC: {order.buyer.nationalId}</span>
                              <span className="bg-slate-100 px-1.5 py-0.5 rounded">Tel: {order.buyer.contactNumber}</span>
                            </div>
                          </div>

                          <div className="text-[11px] text-slate-700 bg-slate-50 rounded-xl p-2.5 space-y-0.5">
                            {order.items.map((it, idx) => {
                              const optText = formatOrderOptions(it.selectedOptions);
                              return (
                                <p key={idx} className="truncate">
                                  • {it.name}
                                  {optText ? (
                                    <span className="text-[#8B0000] font-semibold"> ({optText})</span>
                                  ) : null}{' '}
                                  <span className="text-slate-400 font-mono">×{it.quantity}</span>
                                </p>
                              );
                            })}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                order.status === 'COMPLETED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : order.status === 'PENDING_PAYMENT'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {order.status === 'COMPLETED' && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                              {order.status}
                            </span>
                            {order.slipImageUrl && (
                              <button
                                type="button"
                                onClick={() => setSelectedOrder(order)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-900 hover:bg-amber-100 text-[11px] font-bold transition"
                              >
                                <Receipt className="w-3 h-3" />
                                Slip Attached
                              </button>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {order.slipImageUrl && (
                              <button
                                type="button"
                                onClick={() => setSelectedOrder(order)}
                                className="inline-flex items-center justify-center gap-1 min-h-[38px] px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold text-xs transition"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                View Slip
                              </button>
                            )}
                            <select
                              disabled={updatingOrderId === order.id}
                              value={order.status}
                              onChange={async (e) => {
                                const nextStatus = e.target.value as OrderPaymentStatus;
                                setUpdatingOrderId(order.id);
                                try {
                                  const res = await apiClient.updateAdminOrderStatus(order.id, nextStatus);
                                  const updated = res.data.order;
                                  setOrdersList((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
                                  onToast(`Order ${order.orderNumber} updated to ${nextStatus}`, 'success');
                                } catch (err) {
                                  onToast(err instanceof Error ? err.message : 'Status update failed', 'error');
                                } finally {
                                  setUpdatingOrderId(null);
                                }
                              }}
                              className="flex-1 min-h-[38px] text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-medium focus:outline-none"
                            >
                              <option value="COMPLETED">Mark COMPLETED</option>
                              <option value="PENDING_PAYMENT">Mark PENDING</option>
                              <option value="FAILED">Mark FAILED</option>
                              <option value="CANCELLED">Mark CANCELLED</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => setSelectedOrder(order)}
                              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-xs"
                            >
                              Inspect
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Orders Table (>= lg) */}
                    <div className="hidden lg:block overflow-x-auto">
                      <table className="w-full text-left text-xs text-slate-600">
                        <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-100">
                          <tr>
                            <th className="py-3 px-4">Order Reference</th>
                            <th className="py-3 px-4">Buyer Information</th>
                            <th className="py-3 px-4">Items</th>
                            <th className="py-3 px-4">Total</th>
                            <th className="py-3 px-4">Payment Status</th>
                            <th className="py-3 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredOrders.map((order) => (
                            <tr key={order.id} className="hover:bg-slate-50/60 transition">
                              <td className="py-3.5 px-4 font-mono">
                                <span className="font-bold text-slate-900 block">{order.orderNumber}</span>
                                <span className="text-[10px] text-slate-400">
                                  {new Date(order.createdAt).toLocaleDateString()} {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </td>

                              <td className="py-3.5 px-4">
                                <p className="font-bold text-slate-900">{order.buyer.fullName}</p>
                                <p className="text-[11px] text-slate-600">{order.buyer.institutionName}</p>
                                <div className="flex flex-wrap gap-2 text-[10px] text-slate-500 mt-1 font-mono">
                                  <span className="bg-slate-100 px-1.5 py-0.5 rounded">Reg: {order.buyer.collegeRegNo}</span>
                                  <span className="bg-slate-100 px-1.5 py-0.5 rounded">NIC: {order.buyer.nationalId}</span>
                                  <span className="bg-slate-100 px-1.5 py-0.5 rounded">Tel: {order.buyer.contactNumber}</span>
                                </div>
                              </td>

                              <td className="py-3.5 px-4">
                                <div className="space-y-0.5 max-w-xs">
                                  {order.items.map((it, idx) => {
                                    const optText = formatOrderOptions(it.selectedOptions);
                                    return (
                                      <p key={idx} className="text-[11px] text-slate-700 truncate">
                                        • {it.name}
                                        {optText ? (
                                          <span className="text-[#8B0000] font-semibold"> ({optText})</span>
                                        ) : null}{' '}
                                        <span className="text-slate-400 font-mono">×{it.quantity}</span>
                                      </p>
                                    );
                                  })}
                                </div>
                              </td>

                              <td className="py-3.5 px-4 font-mono font-bold text-[#8B0000] tabular-nums whitespace-nowrap">
                                Rs. {order.totalAmountLkr.toLocaleString()}.00
                              </td>

                              <td className="py-3.5 px-4">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                      order.status === 'COMPLETED'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : order.status === 'PENDING_PAYMENT'
                                          ? 'bg-amber-100 text-amber-800'
                                          : 'bg-red-100 text-red-800'
                                    }`}
                                  >
                                    {order.status === 'COMPLETED' && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                                    {order.status}
                                  </span>
                                  {order.slipImageUrl && (
                                    <button
                                      type="button"
                                      onClick={() => setSelectedOrder(order)}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-300 text-amber-900 hover:bg-amber-100 text-[10px] font-bold transition"
                                    >
                                      <Receipt className="w-3 h-3" />
                                      Slip Attached
                                    </button>
                                  )}
                                </div>
                                {order.bankTransferRef && (
                                  <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                                    Ref: {order.bankTransferRef}
                                  </p>
                                )}
                                {order.payherePaymentId && (
                                  <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                                    Txn: {order.payherePaymentId}
                                  </p>
                                )}
                              </td>

                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <div className="flex items-center justify-end gap-2">
                                  {order.slipImageUrl && (
                                    <button
                                      type="button"
                                      onClick={() => setSelectedOrder(order)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold text-[11px] transition"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      View Slip
                                    </button>
                                  )}
                                  <select
                                    disabled={updatingOrderId === order.id}
                                    value={order.status}
                                    onChange={async (e) => {
                                      const nextStatus = e.target.value as OrderPaymentStatus;
                                      setUpdatingOrderId(order.id);
                                      try {
                                        const res = await apiClient.updateAdminOrderStatus(order.id, nextStatus);
                                        const updated = res.data.order;
                                        setOrdersList((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
                                        onToast(`Order ${order.orderNumber} updated to ${nextStatus}`, 'success');
                                      } catch (err) {
                                        onToast(err instanceof Error ? err.message : 'Status update failed', 'error');
                                      } finally {
                                        setUpdatingOrderId(null);
                                      }
                                    }}
                                    className="text-[11px] border border-slate-200 rounded-lg px-2 py-1 bg-white font-medium focus:outline-none"
                                  >
                                    <option value="COMPLETED">Mark COMPLETED</option>
                                    <option value="PENDING_PAYMENT">Mark PENDING</option>
                                    <option value="FAILED">Mark FAILED</option>
                                    <option value="CANCELLED">Mark CANCELLED</option>
                                  </select>

                                  <button
                                    type="button"
                                    onClick={() => setSelectedOrder(order)}
                                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-[11px]"
                                  >
                                    Inspect
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                );
              })()}
            </section>

            {/* Inspect Order Modal */}
            {selectedOrder && (
              <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-sm">
                <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-xl w-full shadow-2xl border border-slate-100 max-h-[92dvh] flex flex-col overflow-hidden">
                  <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
                    <div className="min-w-0">
                      <h3 className="font-serif text-base sm:text-lg font-bold text-slate-900 truncate">
                        Order Details: {selectedOrder.orderNumber}
                      </h3>
                      <p className="text-[11px] sm:text-xs text-slate-500">
                        Placed on {new Date(selectedOrder.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(null)}
                      aria-label="Close order details"
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 text-slate-500 shrink-0"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="p-4 sm:p-6 flex-1 overflow-y-auto space-y-4">
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-2 text-xs">
                      <p className="font-bold text-slate-900 text-sm">{selectedOrder.buyer.fullName}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-slate-600">
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase font-semibold block">Institution</span>
                          <p className="font-medium text-slate-800">{selectedOrder.buyer.institutionName}</p>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase font-semibold block">College Reg No</span>
                          <p className="font-mono text-slate-800">{selectedOrder.buyer.collegeRegNo}</p>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase font-semibold block">National ID</span>
                          <p className="font-mono text-slate-800">{selectedOrder.buyer.nationalId}</p>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase font-semibold block">Contact Number</span>
                          <p className="font-medium text-slate-800">{selectedOrder.buyer.contactNumber}</p>
                        </div>
                        <div className="sm:col-span-2">
                          <span className="text-[10px] text-slate-400 uppercase font-semibold block">Delivery Address</span>
                          <p className="text-slate-800 break-words">{selectedOrder.buyer.address}</p>
                        </div>
                        {selectedOrder.buyer.email && (
                          <div className="sm:col-span-2">
                            <span className="text-[10px] text-slate-400 uppercase font-semibold block">Email</span>
                            <p className="text-slate-800 break-all">{selectedOrder.buyer.email}</p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Items */}
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 mb-2">Purchased Items</h4>
                      <div className="border border-slate-100 rounded-xl overflow-x-auto text-xs">
                        <table className="w-full min-w-[380px]">
                          <thead className="bg-slate-50 text-slate-500 border-b border-slate-100 text-[11px]">
                            <tr>
                              <th className="py-2 px-3 text-left">Item</th>
                              <th className="py-2 px-3 text-center">Qty</th>
                              <th className="py-2 px-3 text-right">Price</th>
                              <th className="py-2 px-3 text-right">Subtotal</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {selectedOrder.items.map((it, idx) => {
                              const optText = formatOrderOptions(it.selectedOptions);
                              return (
                                <tr key={idx}>
                                  <td className="py-2 px-3 font-medium text-slate-800">
                                    <div>{it.name}</div>
                                    {optText && (
                                      <div className="text-[10px] font-semibold text-[#8B0000] mt-0.5">
                                        {optText}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2 px-3 text-center font-mono">{it.quantity}</td>
                                  <td className="py-2 px-3 text-right font-mono">Rs. {it.priceLkr.toLocaleString()}</td>
                                  <td className="py-2 px-3 text-right font-mono font-bold">Rs. {it.subtotalLkr.toLocaleString()}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot className="bg-slate-50/80 font-bold border-t border-slate-200">
                            <tr>
                              <td colSpan={3} className="py-2 px-3 text-right">Total:</td>
                              <td className="py-2 px-3 text-right font-mono text-[#8B0000]">
                                Rs. {selectedOrder.totalAmountLkr.toLocaleString()}.00
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-100 text-xs text-slate-700 space-y-1.5">
                      <div className="flex flex-wrap justify-between gap-2 text-[11px]">
                        <span className="text-slate-500">Payment Method:</span>
                        <span className="font-bold text-slate-900">{selectedOrder.paymentMethod}</span>
                      </div>
                      <div className="flex flex-wrap justify-between gap-2 text-[11px]">
                        <span className="text-slate-500">Merchant Account:</span>
                        <span className="font-mono text-slate-800">
                          {selectedOrder.merchantBank
                            ? `${selectedOrder.merchantBank.bankName} (${selectedOrder.merchantBank.accountNumber})`
                            : 'Bank Of Ceylon (0078713563)'}
                        </span>
                      </div>
                      {selectedOrder.payherePaymentId && (
                        <div className="flex flex-wrap justify-between gap-2 text-[11px]">
                          <span className="text-slate-500">PayHere Txn ID:</span>
                          <span className="font-mono text-slate-800 break-all">{selectedOrder.payherePaymentId}</span>
                        </div>
                      )}
                      {selectedOrder.bankTransferRef && (
                        <div className="flex flex-wrap justify-between gap-2 text-[11px]">
                          <span className="text-slate-500">Bank Transfer Ref:</span>
                          <span className="font-mono text-slate-800 break-all">{selectedOrder.bankTransferRef}</span>
                        </div>
                      )}
                    </div>

                    {/* Uploaded Bank Deposit Slip Viewer */}
                    {selectedOrder.slipImageUrl ? (
                      <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-50/60 border border-amber-200 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Receipt className="w-4 h-4 text-[#8B0000] shrink-0" />
                            <h4 className="text-xs font-bold text-slate-900">
                              Uploaded Bank Deposit / Transfer Slip
                            </h4>
                          </div>
                          <a
                            href={selectedOrder.slipImageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-1 min-h-[36px] px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 text-[11px] font-semibold transition self-start sm:self-auto"
                          >
                            <span>Open Full Slip</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>

                        {selectedOrder.slipImageUrl.toLowerCase().endsWith('.pdf') ? (
                          <div className="space-y-2">
                            <iframe
                              src={selectedOrder.slipImageUrl}
                              title={`Deposit slip PDF for ${selectedOrder.orderNumber}`}
                              className="w-full h-64 sm:h-72 rounded-xl border border-slate-200 bg-white"
                            />
                            <a
                              href={selectedOrder.slipImageUrl}
                              download={`${selectedOrder.orderNumber}-slip.pdf`}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8B0000] hover:underline"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              Download Slip PDF
                            </a>
                          </div>
                        ) : (
                          <a
                            href={selectedOrder.slipImageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block rounded-xl overflow-hidden border border-slate-200 bg-white p-1.5 hover:border-[#8B0000]/40 transition"
                          >
                            <img
                              src={selectedOrder.slipImageUrl}
                              alt={`Deposit slip for ${selectedOrder.orderNumber}`}
                              className="w-full max-h-80 sm:max-h-96 object-contain rounded-lg mx-auto"
                            />
                          </a>
                        )}
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-500 text-center">
                        No deposit slip image was uploaded for this order.
                      </div>
                    )}
                  </div>

                  <div className="px-4 sm:px-6 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end text-xs shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(null)}
                      className="w-full sm:w-auto min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}


        {/* TAB 4: EVENTS MANAGEMENT (admin only) */}
        {activeTab === 'events' && staff.role === 'admin' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-xl font-bold text-slate-900">
                  {editingEventId ? 'Edit Event' : 'Publish New Event'}
                </h2>
                {editingEventId && (
                  <button
                    type="button"
                    onClick={resetEventForm}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveEvent} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Event Title</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    placeholder="National Moot Court Finals 2027"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                    <select
                      value={eventCategory}
                      onChange={(e) => setEventCategory(e.target.value as 'Moot Court' | 'Seminars' | 'Socials' | 'AGM')}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                    >
                      <option value="Moot Court">Moot Court</option>
                      <option value="Seminars">Seminars</option>
                      <option value="Socials">Socials</option>
                      <option value="AGM">AGM</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                    <select
                      value={eventStatus}
                      onChange={(e) => setEventStatus(e.target.value as 'UPCOMING' | 'COMPLETED' | 'CANCELLED')}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                    >
                      <option value="UPCOMING">UPCOMING</option>
                      <option value="COMPLETED">COMPLETED</option>
                      <option value="CANCELLED">CANCELLED</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Event Date</label>
                    <input
                      type="date"
                      required
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Capacity (Seats)</label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={eventCapacity}
                      onChange={(e) => setEventCapacity(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Time Label</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={eventTimeLabel}
                    onChange={(e) => setEventTimeLabel(e.target.value)}
                    placeholder="09:00 AM – 01:00 PM"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Venue</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={eventVenue}
                    onChange={(e) => setEventVenue(e.target.value)}
                    placeholder="Main Auditorium, Sri Lanka Law College"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                  <textarea
                    required
                    minLength={4}
                    rows={4}
                    value={eventDesc}
                    onChange={(e) => setEventDesc(e.target.value)}
                    placeholder="Event overview, eligibility, and guest judges..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Event Poster / Notice Picture (Optional)
                  </label>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      value={eventImageUrl}
                      onChange={(e) => setEventImageUrl(e.target.value)}
                      placeholder="/uploads/... or https://..."
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                    />
                    <label className="cursor-pointer inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{eventUploading ? 'Uploading...' : 'Upload'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleEventImageFile}
                        disabled={eventUploading}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Portrait posters, flyers, and landscape banners supported (JPG, PNG, WebP up to 10 MB).
                  </p>
                  {eventImageUrl && (
                    <div className="mt-2 relative rounded-xl border border-slate-200 bg-slate-50 p-2">
                      <img
                        src={eventImageUrl}
                        alt="Event preview"
                        className="w-full max-h-56 object-contain rounded-lg mx-auto"
                      />
                      <button
                        type="button"
                        onClick={() => setEventImageUrl('')}
                        className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-white/95 border border-slate-200 text-[11px] font-semibold text-red-700 shadow-xs hover:bg-red-50"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Registration Link (Optional)
                  </label>
                  <input
                    type="url"
                    value={eventRegistrationUrl}
                    onChange={(e) => setEventRegistrationUrl(e.target.value)}
                    placeholder="https://forms.gle/... or registration portal URL"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={eventPublished}
                    onChange={(e) => setEventPublished(e.target.checked)}
                    className="rounded border-slate-300 text-[#8B0000]"
                  />
                  Published (visible on public Events Calendar)
                </label>

                <button
                  type="submit"
                  disabled={eventBusy || eventUploading}
                  className="w-full min-h-[42px] py-2.5 px-4 rounded-xl bg-lsu-gradient text-white text-xs font-semibold shadow-sm disabled:opacity-60"
                >
                  {eventBusy
                    ? 'Saving...'
                    : editingEventId
                      ? 'Save Event Changes'
                      : eventPublished
                        ? 'Publish Event'
                        : 'Save Draft Event'}
                </button>
              </form>
            </section>

            <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4">
              <div>
                <h2 className="font-serif text-xl font-bold text-slate-900">Events ({eventsList.length})</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Only published events appear on the public LSU Events Calendar.
                </p>
              </div>

              <div className="space-y-4">
                {eventsList.map((evt) => {
                  const isPub = evt.isPublished !== false;
                  return (
                    <div
                      key={evt.id}
                      className="p-3.5 sm:p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row gap-3.5 sm:gap-4 justify-between"
                    >
                      <div className="flex gap-3.5 sm:gap-4 min-w-0">
                        {evt.imageUrl ? (
                          <img
                            src={evt.imageUrl}
                            alt={evt.title}
                            className="w-16 h-20 sm:w-20 sm:h-24 rounded-xl object-contain bg-slate-50 border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-lsu-gradient text-white flex flex-col items-center justify-center shrink-0">
                            <span className="text-base sm:text-lg font-extrabold leading-none tabular-nums">{evt.dateLabel}</span>
                            <span className="text-[10px] font-bold tracking-widest mt-1">{evt.monthLabel}</span>
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            {isPub ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase tracking-wider">
                                <CheckCircle2 className="w-3 h-3" /> Published
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold uppercase tracking-wider">
                                Draft
                              </span>
                            )}
                            <span className="text-[11px] font-semibold text-[#8B0000]">
                              {evt.category} · {evt.status}
                            </span>
                          </div>
                          <h3 className="font-bold text-sm text-slate-900">{evt.title}</h3>
                          <p className="text-xs text-slate-500 mt-1 line-clamp-2">{evt.description}</p>
                          <div className="text-[11px] text-slate-400 mt-1.5">
                            {evt.dateLabel} {evt.monthLabel} · {evt.timeLabel} · {evt.venue} · {evt.capacity} seats
                          </div>
                          {evt.registrationUrl && (
                            <a
                              href={evt.registrationUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8B0000] hover:underline mt-1.5"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span>Registration Link</span>
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-end gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleEventPublish(evt)}
                          className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {isPub ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          {isPub ? 'Unpublish' : 'Publish'}
                        </button>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEditEvent(evt)}
                            aria-label={`Edit ${evt.title}`}
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteEvent(evt)}
                            aria-label={`Delete ${evt.title}`}
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* TAB 5: OFFICIAL NOTICES MANAGEMENT (admin only) */}
        {activeTab === 'notices' && staff.role === 'admin' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-xl font-bold text-slate-900">
                  {editingNoticeId ? 'Edit Official Notice' : 'Post Official Notice'}
                </h2>
                {editingNoticeId && (
                  <button
                    type="button"
                    onClick={resetNoticeForm}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveNotice} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Notice Title</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={noticeTitle}
                    onChange={(e) => setNoticeTitle(e.target.value)}
                    placeholder="Council Circular: Examination Hall Schedule"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={noticeCategory}
                    onChange={(e) =>
                      setNoticeCategory(e.target.value as 'NOTICE' | 'CIRCULAR' | 'ELECTION' | 'WELFARE' | 'EXAM')
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                  >
                    <option value="NOTICE">NOTICE</option>
                    <option value="CIRCULAR">CIRCULAR</option>
                    <option value="ELECTION">ELECTION</option>
                    <option value="WELFARE">WELFARE</option>
                    <option value="EXAM">EXAM</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Official Notice Document / Letterhead Image (Optional)
                  </label>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      value={noticeImageUrl}
                      onChange={(e) => setNoticeImageUrl(e.target.value)}
                      placeholder="/uploads/... or https://..."
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                    />
                    <label className="cursor-pointer inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{noticeUploading ? 'Uploading...' : 'Upload'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleNoticeImageFile}
                        disabled={noticeUploading}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Supports full portrait / A4 notice images (JPG, PNG, WebP up to 10 MB). Displayed uncropped.
                  </p>
                  {noticeImageUrl && (
                    <div className="mt-2 relative rounded-xl border border-slate-200 bg-slate-50 p-2">
                      <img
                        src={noticeImageUrl}
                        alt="Official notice document preview"
                        className="max-h-72 w-full object-contain rounded-lg mx-auto"
                      />
                      <button
                        type="button"
                        onClick={() => setNoticeImageUrl('')}
                        className="mt-2 text-[11px] font-semibold text-red-700 hover:underline"
                      >
                        Remove notice image
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Notice Details</label>
                  <textarea
                    required
                    minLength={4}
                    rows={4}
                    value={noticeBody}
                    onChange={(e) => setNoticeBody(e.target.value)}
                    placeholder="Official notice text displayed on the Home page banner..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={noticePublished}
                    onChange={(e) => setNoticePublished(e.target.checked)}
                    className="rounded border-slate-300 text-[#8B0000]"
                  />
                  Published (visible on Home page strip)
                </label>

                <button
                  type="submit"
                  disabled={noticeBusy || noticeUploading}
                  className="w-full min-h-[42px] py-2.5 px-4 rounded-xl bg-lsu-gradient text-white text-xs font-semibold shadow-sm disabled:opacity-60"
                >
                  {noticeBusy ? 'Saving...' : editingNoticeId ? 'Save Notice Changes' : 'Publish Notice'}
                </button>
              </form>
            </section>

            <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4">
              <div>
                <h2 className="font-serif text-xl font-bold text-slate-900">
                  Official Notices ({noticesList.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  The two latest published notices appear on the LSU Home page.
                </p>
              </div>

              <div className="space-y-4">
                {noticesList.map((notice) => {
                  const isPub = notice.isPublished !== false;
                  return (
                    <div
                      key={notice.id}
                      className="p-3.5 sm:p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row gap-3.5 sm:gap-4 justify-between"
                    >
                      <div className="flex gap-3.5 min-w-0">
                        {notice.imageUrl ? (
                          <img
                            src={notice.imageUrl}
                            alt={notice.title}
                            className="w-16 h-22 rounded-xl object-contain bg-slate-50 border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                            <Megaphone className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            {isPub ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase tracking-wider">
                                <CheckCircle2 className="w-3 h-3" /> Published
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold uppercase tracking-wider">
                                Draft
                              </span>
                            )}
                            <span className="text-[11px] font-semibold text-[#8B0000]">{notice.category}</span>
                          </div>
                          <h3 className="font-bold text-sm text-slate-900">{notice.title}</h3>
                          <p className="text-xs text-slate-500 mt-1 line-clamp-2">{notice.body}</p>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-end gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleNoticePublish(notice)}
                          className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {isPub ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          {isPub ? 'Unpublish' : 'Publish'}
                        </button>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEditNotice(notice)}
                            aria-label={`Edit ${notice.title}`}
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteNotice(notice)}
                            aria-label={`Delete ${notice.title}`}
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* TAB 6: PUBLICATIONS MANAGEMENT (admin & editor) */}
        {activeTab === 'publications' && (staff.role === 'admin' || staff.role === 'editor') && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-xl font-bold text-slate-900">
                  {editingPubId ? 'Edit Publication' : 'Add Publication'}
                </h2>
                {editingPubId && (
                  <button
                    type="button"
                    onClick={resetPubForm}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <form onSubmit={handleSavePub} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Publication Title</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={pubTitle}
                    onChange={(e) => setPubTitle(e.target.value)}
                    placeholder="Sri Lanka Law Students' Review — Vol. XXIX"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                    <select
                      value={pubCategory}
                      onChange={(e) =>
                        setPubCategory(e.target.value as 'Law Reviews' | 'Union Notes')
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                    >
                      <option value="Law Reviews">Law Reviews</option>
                      <option value="Union Notes">Union Notes</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Issue / Label</label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={pubDateLabel}
                      onChange={(e) => setPubDateLabel(e.target.value)}
                      placeholder="Dec 2026"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Author / Committee</label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={pubAuthor}
                      onChange={(e) => setPubAuthor(e.target.value)}
                      placeholder="LSU Editorial Board"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Read Time</label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={pubReadTime}
                      onChange={(e) => setPubReadTime(e.target.value)}
                      placeholder="10 min read"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Abstract / Excerpt</label>
                  <textarea
                    required
                    minLength={4}
                    rows={4}
                    value={pubExcerpt}
                    onChange={(e) => setPubExcerpt(e.target.value)}
                    placeholder="Summary of the law review or union note..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                  />
                </div>

                {/* Publication Cover Image */}
                <div className="space-y-2 pt-1 border-t border-slate-100">
                  <label className="block text-xs font-semibold text-slate-700 pt-2">
                    Cover Image (Optional)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={pubImageUrl}
                      onChange={(e) => setPubImageUrl(e.target.value)}
                      placeholder="https://... or upload image"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                    />
                    <label className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer shrink-0 transition">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{pubImageUploading ? 'Uploading...' : 'Upload Image'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handlePubImageFile}
                        disabled={pubImageUploading}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <p className="text-[11px] text-slate-400">JPG, PNG, or WebP up to 10 MB. Portrait and landscape covers supported.</p>
                  {pubImageUrl && (
                    <div className="relative rounded-xl border border-slate-200 bg-slate-50 p-2">
                      <img
                        src={pubImageUrl}
                        alt="Publication cover preview"
                        className="w-full max-h-48 object-contain rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => setPubImageUrl('')}
                        aria-label="Remove cover image"
                        className="absolute top-3 right-3 w-7 h-7 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white flex items-center justify-center"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Publication PDF Upload */}
                <div className="space-y-2 pt-1 border-t border-slate-100">
                  <label className="block text-xs font-semibold text-slate-700 pt-2">
                    PDF Edition (Optional)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={pubPdfUrl}
                      onChange={(e) => {
                        setPubPdfUrl(e.target.value);
                        setPubPdfFileName(e.target.value ? e.target.value.split('/').pop() || 'PDF Link' : '');
                      }}
                      placeholder="https://...pdf or upload PDF"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#8B0000]/30"
                    />
                    <label className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-semibold text-[#8B0000] cursor-pointer shrink-0 transition">
                      <FileText className="w-3.5 h-3.5" />
                      <span>{pubPdfUploading ? 'Uploading...' : 'Upload PDF'}</span>
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        onChange={handlePubPdfFile}
                        disabled={pubPdfUploading}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <p className="text-[11px] text-slate-400">PDF document up to 20 MB. Readers download this file directly.</p>
                  {pubPdfUrl && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span className="text-xs font-semibold text-emerald-900 truncate">
                          {pubPdfFileName || 'PDF attached'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={pubPdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-emerald-200 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          Open <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setPubPdfUrl('');
                            setPubPdfFileName('');
                          }}
                          aria-label="Remove attached PDF"
                          className="w-7 h-7 rounded-lg bg-white border border-emerald-200 text-slate-500 hover:text-red-700 flex items-center justify-center"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2.5 pt-1 border-t border-slate-100">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pt-2">
                    <input
                      type="checkbox"
                      checked={pubPublished}
                      onChange={(e) => setPubPublished(e.target.checked)}
                      className="rounded border-slate-300 text-[#8B0000]"
                    />
                    Published (visible in Publications Library)
                  </label>

                  <label className="flex items-center gap-2 text-xs font-semibold text-amber-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pubFeatured}
                      onChange={(e) => setPubFeatured(e.target.checked)}
                      className="rounded border-amber-400 text-[#8B0000]"
                    />
                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                    Featured Publication (displayed in Featured Card)
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={pubBusy || pubImageUploading || pubPdfUploading}
                  className="w-full min-h-[42px] py-2.5 px-4 rounded-xl bg-lsu-gradient text-white text-xs font-semibold shadow-sm disabled:opacity-60"
                >
                  {pubBusy ? 'Saving...' : editingPubId ? 'Save Publication Changes' : 'Publish Publication'}
                </button>
              </form>
            </section>

            <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4">
              <div>
                <h2 className="font-serif text-xl font-bold text-slate-900">
                  Publications ({publicationsList.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Only published items appear in the public Open-Access Publications library. Feature any publication to showcase it in the top Featured Card.
                </p>
              </div>

              <div className="space-y-4">
                {publicationsList.map((pub) => {
                  const isPub = pub.isPublished !== false;
                  const isFeat = Boolean(pub.isFeatured);
                  return (
                    <div
                      key={pub.id}
                      className={`p-3.5 sm:p-4 rounded-2xl border flex flex-col sm:flex-row gap-3.5 sm:gap-4 justify-between ${
                        isFeat ? 'border-amber-300 bg-amber-50/30' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex gap-3 min-w-0">
                        {pub.imageUrl && (
                          <img
                            src={pub.imageUrl}
                            alt={pub.title}
                            className="w-16 h-20 rounded-xl object-contain bg-slate-50 border border-slate-200 shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            {isPub ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase tracking-wider">
                                <CheckCircle2 className="w-3 h-3" /> Published
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold uppercase tracking-wider">
                                Draft
                              </span>
                            )}
                            {isFeat && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-wider">
                                <Star className="w-3 h-3 fill-amber-500 text-amber-600" /> Featured
                              </span>
                            )}
                            {pub.pdfUrl && (
                              <a
                                href={pub.pdfUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 text-[#8B0000] hover:bg-red-100 text-[10px] font-bold uppercase tracking-wider"
                              >
                                <FileText className="w-3 h-3" /> PDF Attached
                              </a>
                            )}
                            <span className="text-[11px] font-semibold text-[#8B0000]">
                              {pub.category} · {pub.publishedLabel}
                            </span>
                          </div>
                          <h3 className="font-bold text-sm text-slate-900">{pub.title}</h3>
                          <p className="text-xs text-slate-500 mt-1 line-clamp-2">{pub.excerpt}</p>
                          <div className="text-[11px] text-slate-400 mt-1.5">
                            {pub.authorName} · {pub.readTime}
                          </div>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-end gap-2 shrink-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleTogglePubFeatured(pub)}
                            className={`inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition ${
                              isFeat
                                ? 'border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-200'
                                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <Star className={`w-3.5 h-3.5 ${isFeat ? 'fill-amber-500 text-amber-600' : ''}`} />
                            {isFeat ? 'Featured' : 'Feature'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTogglePubPublish(pub)}
                            className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {isPub ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            {isPub ? 'Unpublish' : 'Publish'}
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEditPub(pub)}
                            aria-label={`Edit ${pub.title}`}
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePub(pub)}
                            aria-label={`Delete ${pub.title}`}
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
