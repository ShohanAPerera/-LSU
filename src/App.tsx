import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  Megaphone,
  Menu,
  Newspaper,
  Search,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import {
  apiClient,
  type ArticleDto,
  type CommitteeMemberDto,
  type EventDto,
  type NoticeDto,
  type ProductDto,
  type PublicationDto,
  type StaffUserDto,
  type TransparencyDocDto,
} from './lib/apiClient.ts';
import { auth } from './lib/firebase.ts';
import { AboutUsSection } from './components/AboutUsSection.tsx';
import { AdminConsole } from './components/AdminConsole.tsx';
import { ArticleReaderPage } from './components/ArticleReaderPage.tsx';
import { LadyJusticeSculpture } from './components/LadyJusticeSculpture.tsx';
import { LinkedText } from './components/LinkedText.tsx';
import { PayHereCheckoutModal } from './components/PayHereCheckoutModal.tsx';


type SectionId = 'home' | 'about' | 'news' | 'publications' | 'shop' | 'events';

interface CartItem {
  cartKey: string;
  productId: string;
  name: string;
  priceLkr: number;
  quantity: number;
  selectedOptions?: Record<string, string>;
}

function buildCartKey(productId: string, selectedOptions?: Record<string, string>): string {
  if (!selectedOptions) return productId;
  const entries = Object.entries(selectedOptions).sort(([a], [b]) => a.localeCompare(b));
  if (entries.length === 0) return productId;
  return `${productId}::${entries.map(([k, v]) => `${k}=${v}`).join('|')}`;
}

function formatVariantSummary(selectedOptions?: Record<string, string>): string {
  if (!selectedOptions) return '';
  const entries = Object.entries(selectedOptions);
  if (entries.length === 0) return '';
  return entries.map(([k, v]) => `${k}: ${v}`).join(' · ');
}

interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'info' | 'error';
}

const UI_COPY = {
  navHome: 'Home',
  navAbout: 'About Us',
  navNews: 'News',
  navPublications: 'Publications',
  navShop: 'Shop',
  navEvents: 'Events',
  heroBadge: 'Official Representative Body · Est. 1974',
  heroTitle1: 'Empowering',
  heroTitle2: 'Future Legal Mind',
  heroSubtitle:
    "The official Law Students' Union of Sri Lanka at Sri Lanka Law College—championing academic excellence, student welfare, advocacy, and legal leadership for over five decades.",
  ctaPublications: 'Explore Publications',
  ctaEvents: 'Upcoming Events',
  searchPlaceholder: 'Search news, law reviews, union notes...',
  searchBtn: 'Search',
} as const;

function getArticleSlugFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/news\/([^/?#]+)\/?$/);
  return match ? decodeURIComponent(match[1]) : null;
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.location.pathname.startsWith('/admin') : false,
  );
  const [routeArticleSlug, setRouteArticleSlug] = useState<string | null>(() =>
    typeof window !== 'undefined' ? getArticleSlugFromPath(window.location.pathname) : null,
  );
  const [activeSection, setActiveSection] = useState<SectionId>(() =>
    typeof window !== 'undefined' && getArticleSlugFromPath(window.location.pathname) ? 'news' : 'home',
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Public Read-Only Data from /api/v1
  const [notices, setNotices] = useState<NoticeDto[]>([]);
  const [articles, setArticles] = useState<ArticleDto[]>([]);
  const [committee, setCommittee] = useState<CommitteeMemberDto[]>([]);
  const [transparencyDocs, setTransparencyDocs] = useState<TransparencyDocDto[]>([]);
  const [publications, setPublications] = useState<PublicationDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [events, setEvents] = useState<EventDto[]>([]);

  // Filters & Search
  const [quickSearch, setQuickSearch] = useState('');
  const [newsSearch, setNewsSearch] = useState('');
  const [pubFilter, setPubFilter] = useState('All');
  const [eventFilter, setEventFilter] = useState('All');

  // Client-only Shop Bag Preview (no visitor data persisted)
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [productSelections, setProductSelections] = useState<Record<string, Record<string, string>>>({});

  // Reader Modals
  const [previewPub, setPreviewPub] = useState<PublicationDto | null>(null);
  const [readingArticle, setReadingArticle] = useState<ArticleDto | null>(null);
  const [readingNotice, setReadingNotice] = useState<NoticeDto | null>(null);
  const [readingEvent, setReadingEvent] = useState<EventDto | null>(null);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Verified staff identity (controls visibility of bottom-right Staff Admin button)
  const [authorizedStaff, setAuthorizedStaff] = useState<StaffUserDto | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'info' | 'error' = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const path = window.location.pathname;
      setIsAdminRoute(path.startsWith('/admin'));
      const slug = getArticleSlugFromPath(path);
      setRouteArticleSlug(slug);
      if (slug) {
        setActiveSection('news');
      } else {
        setReadingArticle(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadPlatformData = useCallback(async () => {
    try {
      const [homeRes, aboutRes, artRes, pubRes, shopRes, evtRes] = await Promise.all([
        apiClient.getHome(),
        apiClient.getAbout(),
        apiClient.getPublicArticles(),
        apiClient.getPublications(),
        apiClient.getPublicProducts(),
        apiClient.getEvents(),
      ]);

      setNotices(homeRes.data.notices);
      setArticles(artRes.data.articles);
      setCommittee(aboutRes.data.committee);
      setTransparencyDocs(aboutRes.data.transparencyDocs);
      setPublications(pubRes.data.publications);
      setProducts(shopRes.data.products);
      setEvents(evtRes.data.events);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load platform catalog', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    void loadPlatformData();
  }, [loadPlatformData]);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        if (active) setAuthorizedStaff(null);
        return;
      }
      try {
        const res = await apiClient.getStaffMe(false);
        if (active) setAuthorizedStaff(res.data.staff);
      } catch {
        if (active) setAuthorizedStaff(null);
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!routeArticleSlug || articles.length === 0) return;
    const match = articles.find((a) => a.slug === routeArticleSlug);
    if (match) {
      setReadingArticle(match);
      setActiveSection('news');
    }
  }, [routeArticleSlug, articles]);

  const filteredArticles = useMemo(() => {
    const q = newsSearch.trim().toLowerCase();
    if (!q) return articles;
    return articles.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.content.toLowerCase().includes(q) ||
        (a.authorName && a.authorName.toLowerCase().includes(q)),
    );
  }, [articles, newsSearch]);

  const featuredPublication = useMemo(() => {
    return publications.find((p) => p.isFeatured) || publications[0] || null;
  }, [publications]);

  const filteredPublications = useMemo(() => {
    return publications.filter((p) => {
      const matchesCat = pubFilter === 'All' || p.category === pubFilter;
      const q = quickSearch.trim().toLowerCase();
      const matchesSearch =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.excerpt.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [publications, pubFilter, quickSearch]);

  const filteredNotices = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    if (!q) return notices;
    return notices.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q),
    );
  }, [notices, quickSearch]);

  const filteredEvents = useMemo(() => {
    if (eventFilter === 'All') return events;
    return events.filter((e) => e.category === eventFilter);
  }, [events, eventFilter]);

  const cartQty = useMemo(() => cart.reduce((s, i) => s + i.quantity, 0), [cart]);
  const cartSubtotal = useMemo(() => cart.reduce((s, i) => s + i.priceLkr * i.quantity, 0), [cart]);

  function openAdminRoute() {
    window.history.pushState({}, '', '/admin');
    setIsAdminRoute(true);
    setRouteArticleSlug(null);
    setReadingArticle(null);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function exitAdminRoute() {
    window.history.pushState({}, '', '/');
    setIsAdminRoute(false);
    setRouteArticleSlug(null);
    setReadingArticle(null);
    void loadPlatformData();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openArticle(article: ArticleDto) {
    window.history.pushState({}, '', `/news/${encodeURIComponent(article.slug)}`);
    setRouteArticleSlug(article.slug);
    setReadingArticle(article);
    setActiveSection('news');
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function closeArticle() {
    window.history.pushState({}, '', '/');
    setRouteArticleSlug(null);
    setReadingArticle(null);
    setActiveSection('news');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const handleStaffSessionChange = useCallback((staff: StaffUserDto | null) => {
    setAuthorizedStaff(staff);
  }, []);

  function navigateTo(section: SectionId) {
    if (window.location.pathname.startsWith('/admin') || window.location.pathname.startsWith('/news/')) {
      window.history.pushState({}, '', '/');
      setIsAdminRoute(false);
      setRouteArticleSlug(null);
    }
    setReadingArticle(null);
    setActiveSection(section);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleQuickSearch(e: FormEvent) {
    e.preventDefault();
    const q = quickSearch.trim();
    if (q) {
      setNewsSearch(q);
      navigateTo('news');
      showToast(`Filtered news & content for "${q}"`, 'info');
    } else {
      navigateTo('news');
    }
  }

  async function handleDownloadPublication(pub: PublicationDto) {
    try {
      const res = await apiClient.downloadPublication(pub.id);
      const url = res.data.signedUrl;
      const isExternal = /^https?:\/\//i.test(url) && !url.startsWith(window.location.origin);
      const link = document.createElement('a');
      link.href = url;
      if (isExternal) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      } else {
        link.download = `${pub.slug}.pdf`;
      }
      document.body.appendChild(link);
      link.click();
      link.remove();
      showToast(isExternal ? `Opening ${pub.title} PDF` : `Downloading ${pub.title}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not download publication', 'error');
    }
  }

  function getResolvedProductOptions(product: ProductDto): Record<string, string> | undefined {
    const groups = product.variantGroups || [];
    if (groups.length === 0) return undefined;
    const current = productSelections[product.id] || {};
    const resolved: Record<string, string> = {};
    for (const group of groups) {
      resolved[group.label] = current[group.label] || group.options[0];
    }
    return resolved;
  }

  function addToCart(product: ProductDto) {
    const selectedOptions = getResolvedProductOptions(product);
    const cartKey = buildCartKey(product.id, selectedOptions);
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.cartKey === cartKey);
      if (idx >= 0) {
        return prev.map((item, i) => (i === idx ? { ...item, quantity: item.quantity + 1 } : item));
      }
      return [
        ...prev,
        {
          cartKey,
          productId: product.id,
          name: product.name,
          priceLkr: product.priceLkr,
          quantity: 1,
          selectedOptions,
        },
      ];
    });
    const suffix = formatVariantSummary(selectedOptions);
    showToast(`Added ${product.name}${suffix ? ` (${suffix})` : ''} to bag`, 'success');
  }

  if (isAdminRoute) {
    return (
      <>
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:bottom-6 sm:right-6 sm:max-w-sm z-50 flex flex-col gap-2.5 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`px-4 py-3 rounded-xl shadow-lg text-xs font-semibold text-white pointer-events-auto border border-white/10 ${
                t.type === 'error' ? 'bg-slate-900' : t.type === 'success' ? 'bg-[#8B0000]' : 'bg-slate-800'
              }`}
            >
              {t.message}
            </div>
          ))}
        </div>
        <AdminConsole
          onStaffSessionChange={handleStaffSessionChange}
          onExitAdmin={exitAdminRoute}
          onCatalogUpdated={() => void loadPlatformData()}
          onToast={showToast}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-slate-900">
      {/* Toast Notifications */}
      <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:bottom-6 sm:right-6 sm:max-w-sm z-50 flex flex-col gap-2.5 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-3 rounded-xl shadow-lg text-xs font-semibold text-white pointer-events-auto border border-white/10 ${
              t.type === 'error' ? 'bg-slate-900' : t.type === 'success' ? 'bg-[#8B0000]' : 'bg-slate-800'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>

      {/* Clean Sticky Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-5 lg:gap-8">
          <button
            onClick={() => navigateTo('home')}
            className="flex items-center gap-2 sm:gap-2.5 text-left group min-w-0"
          >
            <img
              src="/assets/aistudio/lsu_logo_87905a4d.jfif"
              alt="Law Students' Union of Sri Lanka Official Logo"
              className="w-8 h-8 sm:w-10 sm:h-10 object-contain rounded-full bg-white shrink-0"
            />
            <span className="font-serif font-bold text-sm sm:text-base lg:text-lg leading-tight text-slate-900 group-hover:text-[#8B0000] transition truncate">
              Law Students&apos; Union of Sri Lanka
            </span>
          </button>

          <nav className="hidden lg:flex items-center gap-7" aria-label="Main Navigation">
            {(
              [
                { id: 'home', label: UI_COPY.navHome },
                { id: 'about', label: UI_COPY.navAbout },
                { id: 'news', label: UI_COPY.navNews },
                { id: 'publications', label: UI_COPY.navPublications },
                { id: 'shop', label: UI_COPY.navShop },
                { id: 'events', label: UI_COPY.navEvents },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => navigateTo(item.id)}
                className={`py-1 text-sm font-medium transition whitespace-nowrap shrink-0 border-b-2 ${
                  activeSection === item.id
                    ? 'text-[#8B0000] border-[#8B0000] font-semibold'
                    : 'text-slate-600 border-transparent hover:text-[#8B0000]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <button
              onClick={() => setCartOpen(true)}
              aria-label="Open Shopping Bag"
              className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-700 hover:text-[#8B0000] hover:bg-red-50 transition"
            >
              <ShoppingBag className="w-5 h-5" />
              {cartQty > 0 && (
                <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#8B0000] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {cartQty}
                </span>
              )}
            </button>

            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle Menu"
              className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 sm:px-6 py-4 space-y-3 shadow-lg">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2">
              {(
                [
                  { id: 'home', label: UI_COPY.navHome },
                  { id: 'about', label: UI_COPY.navAbout },
                  { id: 'news', label: UI_COPY.navNews },
                  { id: 'publications', label: UI_COPY.navPublications },
                  { id: 'shop', label: UI_COPY.navShop },
                  { id: 'events', label: UI_COPY.navEvents },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  onClick={() => navigateTo(item.id)}
                  className={`w-full min-h-[44px] text-left px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                    activeSection === item.id ? 'bg-red-50 text-[#8B0000] font-semibold' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1">
        {/* DEDICATED ARTICLE READER PAGE */}
        {readingArticle ? (
          <ArticleReaderPage
            article={readingArticle}
            relatedArticles={articles.filter((a) => a.id !== readingArticle.id)}
            onBack={closeArticle}
            onSelectArticle={openArticle}
            onToast={showToast}
          />
        ) : (
          <>
        {/* SECTION 1: HOME */}
        {activeSection === 'home' && (
          <div>
            <div className="relative bg-white hero-pattern overflow-hidden border-b border-slate-100">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12 sm:pt-10 sm:pb-16 lg:pt-14 lg:pb-20">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-center">
                  <div className="lg:col-span-6 space-y-5 sm:space-y-7">
                    <p className="text-xs font-semibold tracking-wider uppercase text-[#8B0000]">
                      {UI_COPY.heroBadge}
                    </p>

                    <h1 className="font-serif text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.08] text-balance">
                      {UI_COPY.heroTitle1}
                      <br />
                      <span className="text-lsu-gradient">{UI_COPY.heroTitle2}</span>
                    </h1>

                    <p className="text-sm sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                      {UI_COPY.heroSubtitle}
                    </p>

                    <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-4 pt-1">
                      <button
                        onClick={() => navigateTo('publications')}
                        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 sm:px-7 py-3 rounded-full bg-lsu-gradient text-white text-sm font-semibold shadow-md whitespace-nowrap shrink-0 transition"
                      >
                        <span>{UI_COPY.ctaPublications}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => navigateTo('events')}
                        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 sm:px-7 py-3 rounded-full bg-white text-[#8B0000] border border-[#8B0000]/25 hover:border-[#8B0000] hover:bg-red-50/40 text-sm font-semibold whitespace-nowrap shrink-0 transition"
                      >
                        {UI_COPY.ctaEvents}
                      </button>
                    </div>

                    <form onSubmit={handleQuickSearch} className="max-w-lg pt-1 sm:pt-2">
                      <div className="flex items-center bg-white border border-slate-200 rounded-2xl p-1.5 shadow-sm focus-within:ring-2 focus-within:ring-[#C62828]/30 gap-1">
                        <Search className="w-4 h-4 text-slate-400 ml-2.5 sm:ml-3 shrink-0" />
                        <input
                          type="text"
                          value={quickSearch}
                          onChange={(e) => setQuickSearch(e.target.value)}
                          placeholder={UI_COPY.searchPlaceholder}
                          className="w-full min-w-0 bg-transparent px-2 sm:px-3 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl bg-[#8B0000] hover:bg-[#C62828] text-white text-xs font-semibold shrink-0 transition"
                        >
                          {UI_COPY.searchBtn}
                        </button>
                      </div>
                    </form>
                  </div>

                  <div className="lg:col-span-6">
                    <LadyJusticeSculpture />
                  </div>
                </div>

                {/* Live Official Notices Strip */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 mt-8 sm:mt-10">
                  {notices.slice(0, 2).map((n) => (
                    <div
                      key={n.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setReadingNotice(n)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setReadingNotice(n);
                        }
                      }}
                      className="cursor-pointer text-left group glass-card rounded-2xl p-4 sm:p-5 flex items-center gap-3.5 sm:gap-4 hover:border-[#C62828]/40 transition-all"
                    >
                      {n.imageUrl ? (
                        <img
                          src={n.imageUrl}
                          alt={n.title}
                          className="w-12 h-16 sm:w-14 sm:h-20 rounded-xl object-contain bg-white border border-slate-200 shrink-0 shadow-xs"
                        />
                      ) : (
                        <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-red-50 text-[#C62828] flex items-center justify-center shrink-0">
                          <Megaphone className="w-5 h-5" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] sm:text-xs font-medium text-[#8B0000] truncate">{n.category} · Official Notice</span>
                          <span className="text-[11px] font-semibold text-[#8B0000] sm:opacity-0 sm:group-hover:opacity-100 transition shrink-0">
                            View →
                          </span>
                        </div>
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate mt-0.5">{n.title}</h3>
                        <p className="text-xs text-slate-600 line-clamp-2 sm:truncate mt-0.5">
                          <LinkedText text={n.body} />
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
                {notices.length > 0 && (
                  <div className="mt-3.5 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setPubFilter('Notices');
                        navigateTo('publications');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8B0000] hover:underline"
                    >
                      <span>
                        {notices.length > 2
                          ? `View all ${notices.length} notices in Publications`
                          : 'View notices in Publications'}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Latest Published News */}
            {articles.length > 0 && (
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-14 pb-4">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-6 sm:mb-8">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-[#C62828]">Latest Updates</p>
                    <h2 className="font-serif text-2xl sm:text-3xl font-bold text-slate-900 mt-1">Union News &amp; Dispatches</h2>
                  </div>
                  <button
                    onClick={() => navigateTo('news')}
                    className="self-start sm:self-auto inline-flex items-center gap-1.5 min-h-[36px] text-xs font-bold text-[#8B0000] hover:underline"
                  >
                    View all news
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
                  {articles.slice(0, 3).map((article) => (
                    <article
                      key={article.id}
                      onClick={() => openArticle(article)}
                      className="cursor-pointer bg-white rounded-2xl border border-slate-200/80 overflow-hidden hover:border-[#C62828]/40 transition flex flex-col"
                    >
                      {article.imageUrl ? (
                        <img
                          src={article.imageUrl}
                          alt={article.title}
                          className="h-44 w-full object-cover border-b border-slate-100"
                        />
                      ) : (
                        <div className="h-44 bg-gradient-to-br from-red-50 to-slate-50 border-b border-slate-100 flex items-center justify-center text-[#8B0000]/40">
                          <Newspaper className="w-10 h-10" />
                        </div>
                      )}
                      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-3">
                        <div>
                          <div className="text-[11px] font-semibold text-[#8B0000]">
                            {article.publishedAt
                              ? new Date(article.publishedAt).toLocaleDateString('en-LK', {
                                  year: 'numeric',
                                  month: 'short',
                                  day: 'numeric',
                                })
                              : 'Union Dispatch'}
                          </div>
                          <h3 className="font-serif text-lg font-bold text-slate-900 leading-snug mt-1">
                            {article.title}
                          </h3>
                          <p className="text-xs text-slate-600 line-clamp-3 mt-2 leading-relaxed">
                            <LinkedText text={article.content} />
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-[#8B0000] inline-flex items-center gap-1">
                          Read story <ArrowRight className="w-3 h-3" />
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}

            {/* Core Pillars */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
              <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-12">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#C62828]">Our Mandate</p>
                <h2 className="font-serif text-2xl sm:text-4xl font-bold text-slate-900 mt-2">
                  Serving the Legal Fraternity
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
                <div className="bg-white rounded-2xl p-5 sm:p-7 border border-slate-200/80">
                  <div className="w-11 h-11 rounded-xl bg-lsu-gradient text-white flex items-center justify-center mb-4 sm:mb-5">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mb-2">Academic Excellence</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Access curated union notes, peer-reviewed law journals, and moot court training workshops.
                  </p>
                </div>
                <div className="bg-white rounded-2xl p-5 sm:p-7 border border-slate-200/80">
                  <div className="w-11 h-11 rounded-xl bg-lsu-gradient text-white flex items-center justify-center mb-4 sm:mb-5">
                    <Users className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mb-2">Student Welfare &amp; Voice</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Dedicated representation before the Council of Legal Education, scholarships, and student welfare support.
                  </p>
                </div>
                <div className="bg-white rounded-2xl p-5 sm:p-7 border border-slate-200/80">
                  <div className="w-11 h-11 rounded-xl bg-lsu-gradient text-white flex items-center justify-center mb-4 sm:mb-5">
                    <Globe className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mb-2">Advocacy &amp; Outreach</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Pro-bono legal aid clinics, constitutional literacy drives, and national inter-university moot competitions.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SECTION 2: ABOUT US */}
        {activeSection === 'about' && (
          <AboutUsSection
            committee={committee}
            transparencyDocs={transparencyDocs}
            onNavigate={navigateTo}
          />
        )}

        {/* SECTION 3: NEWS ARTICLES (Public Read-Only) */}
        {activeSection === 'news' && (
          <section className="py-8 sm:py-12 lg:py-16">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-10">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-[#C62828]">LSU Newsroom</p>
                  <h2 className="font-serif text-2xl sm:text-4xl font-bold text-slate-900 mt-1">
                    News &amp; Official Articles
                  </h2>
                  <p className="text-sm text-slate-600 mt-1">
                    Published announcements, moot reports, and community dispatches from Sri Lanka Law College.
                  </p>
                </div>
                <div className="flex items-center bg-white border border-slate-200 rounded-xl px-3.5 min-h-[44px] w-full md:w-72">
                  <Search className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                  <input
                    type="text"
                    value={newsSearch}
                    onChange={(e) => setNewsSearch(e.target.value)}
                    placeholder="Filter published news..."
                    className="w-full text-sm sm:text-xs bg-transparent focus:outline-none"
                  />
                </div>
              </div>

              {filteredArticles.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 sm:p-12 text-center text-sm text-slate-500">
                  No published news articles match your search yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
                  {filteredArticles.map((article) => (
                    <article
                      key={article.id}
                      className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        {article.imageUrl ? (
                          <img
                            src={article.imageUrl}
                            alt={article.title}
                            className="h-48 w-full object-cover border-b border-slate-100"
                          />
                        ) : (
                          <div className="h-48 bg-gradient-to-br from-red-50 to-slate-50 border-b border-slate-100 flex items-center justify-center text-[#8B0000]/35">
                            <Newspaper className="w-10 h-10" />
                          </div>
                        )}
                        <div className="p-5 sm:p-6">
                          <div className="text-xs text-slate-500 mb-2">
                            <span className="font-semibold text-[#8B0000]">{article.authorName || 'LSU Editorial'}</span>
                            {article.publishedAt && (
                              <>
                                <span> · </span>
                                <span>
                                  {new Date(article.publishedAt).toLocaleDateString('en-LK', {
                                    year: 'numeric',
                                    month: 'short',
                                    day: 'numeric',
                                  })}
                                </span>
                              </>
                            )}
                          </div>
                          <h3 className="font-serif text-lg font-bold text-slate-900 leading-snug mb-2">
                            {article.title}
                          </h3>
                          <p className="text-xs text-slate-600 line-clamp-4 leading-relaxed">
                            <LinkedText text={article.content} />
                          </p>
                        </div>
                      </div>
                      <div className="px-5 sm:px-6 pb-5 pt-3 border-t border-slate-100 flex justify-end">
                        <button
                          onClick={() => openArticle(article)}
                          className="min-h-[40px] sm:min-h-[36px] px-4 py-2 rounded-lg bg-red-50 hover:bg-[#8B0000] text-[#8B0000] hover:text-white text-xs font-semibold transition"
                        >
                          Read Article
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* SECTION 4: PUBLICATIONS */}
        {activeSection === 'publications' && (
          <section className="py-8 sm:py-12 lg:py-16">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-10">
              {pubFilter !== 'Notices' && featuredPublication && (
                <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-lsu-gradient p-6 sm:p-8 lg:p-12 text-white shadow-xl shadow-red-950/15 ring-1 ring-inset ring-white/15">
                  {featuredPublication.imageUrl && (
                    <>
                      <img
                        src={featuredPublication.imageUrl}
                        alt=""
                        aria-hidden="true"
                        className="absolute inset-0 w-full h-full object-cover object-center scale-[1.03] pointer-events-none select-none"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-[#3b0303]/95 via-[#6e0707]/85 to-[#6e0707]/55 md:bg-gradient-to-r md:from-[#3b0303]/95 md:via-[#6e0707]/82 md:to-[#8B0000]/35 pointer-events-none"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(244,223,143,0.14),transparent_55%)] pointer-events-none"
                      />
                    </>
                  )}
                  <div className="relative z-10 max-w-2xl">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/90 mb-2.5 sm:mb-3 drop-shadow-xs">
                      <span>Featured Publication · {featuredPublication.publishedLabel}</span>
                    </div>
                    <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold leading-tight drop-shadow-xs">
                      {featuredPublication.title}
                    </h2>
                    <p className="text-white/90 mt-3 text-sm sm:text-base leading-relaxed drop-shadow-xs">
                      <LinkedText
                        text={featuredPublication.excerpt}
                        linkClassName="text-white underline decoration-white/80 hover:decoration-white font-semibold break-all"
                      />
                    </p>
                    <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 mt-6">
                      <button
                        onClick={() => setPreviewPub(featuredPublication)}
                        className="min-h-[44px] px-6 py-3 rounded-full bg-white text-[#8B0000] text-sm font-bold hover:bg-red-50 shadow-md shadow-black/15 transition text-center"
                      >
                        Read Preview
                      </button>
                      <button
                        onClick={() => handleDownloadPublication(featuredPublication)}
                        className="min-h-[44px] px-6 py-3 rounded-full bg-white/15 backdrop-blur-sm border border-white/35 text-white text-sm font-semibold hover:bg-white/25 transition text-center"
                      >
                        Download PDF
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl w-full sm:w-fit overflow-x-auto no-scrollbar">
                  {['All', 'Law Reviews', 'Union Notes', 'Notices'].map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setPubFilter(cat)}
                      className={`min-h-[40px] sm:min-h-[34px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                        pubFilter === cat ? 'bg-white text-[#8B0000] shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <span className="text-xs font-medium text-slate-500 tabular-nums">
                  {pubFilter === 'Notices'
                    ? `Showing ${filteredNotices.length} notice${filteredNotices.length !== 1 ? 's' : ''}`
                    : pubFilter === 'All'
                      ? `Showing ${filteredPublications.length} publication${filteredPublications.length !== 1 ? 's' : ''} · ${filteredNotices.length} notice${filteredNotices.length !== 1 ? 's' : ''}`
                      : `Showing ${filteredPublications.length} publication${filteredPublications.length !== 1 ? 's' : ''}`}
                </span>
              </div>

              {pubFilter !== 'Notices' && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
                  {filteredPublications.map((p) => (
                    <article key={p.id} className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden flex flex-col justify-between">
                      <div>
                        {p.imageUrl && (
                          <div className="bg-slate-50 border-b border-slate-100 p-3 flex items-center justify-center">
                            <img
                              src={p.imageUrl}
                              alt={p.title}
                              className="w-full h-52 object-contain rounded-xl"
                            />
                          </div>
                        )}
                        <div className="p-5 sm:p-6">
                          <div className="text-xs text-slate-500 mb-3 flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-[#8B0000]">{p.category}</span>
                            <span>·</span>
                            <span>{p.publishedLabel}</span>
                            <span>·</span>
                            <span>Open Access</span>
                            {p.isFeatured && (
                              <span className="ml-auto px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-wider">
                                Featured
                              </span>
                            )}
                          </div>
                          <h3 className="font-serif text-lg font-bold text-slate-900 leading-snug mb-2">{p.title}</h3>
                          <p className="text-xs text-slate-600 leading-relaxed mb-1">
                            <LinkedText text={p.excerpt} />
                          </p>
                        </div>
                      </div>
                      <div className="px-5 sm:px-6 pb-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                        <div className="text-xs text-slate-500 truncate">
                          {p.authorName} · {p.readTime}
                        </div>
                        <button
                          onClick={() => setPreviewPub(p)}
                          className="min-h-[40px] sm:min-h-[34px] px-4 py-1.5 rounded-lg bg-red-50 hover:bg-[#8B0000] text-[#8B0000] hover:text-white text-xs font-semibold shrink-0 transition"
                        >
                          Read
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              {(pubFilter === 'All' || pubFilter === 'Notices') && (
                <div
                  id="publications-notices"
                  className={pubFilter === 'All' ? 'pt-6 sm:pt-8 border-t border-slate-200/80 space-y-5 sm:space-y-6' : 'space-y-5 sm:space-y-6'}
                >
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-widest text-[#C62828]">Official Archive</p>
                      <h3 className="font-serif text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
                        Official Notices
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 mt-1">
                        The latest two notices are featured on the landing page. All published notices and circulars are archived here.
                      </p>
                    </div>
                  </div>

                  {filteredNotices.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                      No official notices match your search right now.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
                      {filteredNotices.map((n) => (
                        <article
                          key={n.id}
                          className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden flex flex-col justify-between hover:border-[#C62828]/40 transition"
                        >
                          <div>
                            {n.imageUrl ? (
                              <div className="bg-slate-50 border-b border-slate-100 p-3 flex items-center justify-center">
                                <img
                                  src={n.imageUrl}
                                  alt={n.title}
                                  className="w-full h-52 object-contain rounded-xl"
                                />
                              </div>
                            ) : (
                              <div className="h-24 bg-gradient-to-br from-red-50 to-slate-50 border-b border-slate-100 flex items-center justify-center text-[#8B0000]/40">
                                <Megaphone className="w-8 h-8" />
                              </div>
                            )}
                            <div className="p-5 sm:p-6">
                              <div className="text-xs text-slate-500 mb-2.5 flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-[#8B0000]">{n.category}</span>
                                {n.publishedAt && (
                                  <>
                                    <span>·</span>
                                    <span>
                                      {new Date(n.publishedAt).toLocaleDateString('en-LK', {
                                        year: 'numeric',
                                        month: 'short',
                                        day: 'numeric',
                                      })}
                                    </span>
                                  </>
                                )}
                              </div>
                              <h4 className="font-serif text-lg font-bold text-slate-900 leading-snug mb-2">
                                {n.title}
                              </h4>
                              <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                                <LinkedText text={n.body} />
                              </p>
                            </div>
                          </div>
                          <div className="px-5 sm:px-6 pb-5 pt-3 border-t border-slate-100 flex justify-end">
                            <button
                              type="button"
                              onClick={() => setReadingNotice(n)}
                              className="min-h-[40px] sm:min-h-[34px] px-4 py-1.5 rounded-lg bg-red-50 hover:bg-[#8B0000] text-[#8B0000] hover:text-white text-xs font-semibold transition"
                            >
                              View Notice
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        {/* SECTION 5: SHOP (Public Read-Only Active Products) */}
        {activeSection === 'shop' && (
          <section className="py-8 sm:py-12 lg:py-16">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-10">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-[#C62828]">Official Store</p>
                  <h2 className="font-serif text-2xl sm:text-4xl font-bold text-slate-900 mt-1">
                    LSU Merchandise &amp; Guides
                  </h2>
                  <p className="text-sm text-slate-600 mt-1">
                    Available for collection at the Law Students&apos; Union Office, 244 Hulftsdorp Street, Colombo 12.
                  </p>
                </div>
                <button
                  onClick={() => setCartOpen(true)}
                  className="w-full sm:w-auto self-start md:self-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-lsu-gradient text-white text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  <ShoppingBag className="w-4 h-4" />
                  Estimate Bag ({cartQty})
                </button>
              </div>

              {products.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 sm:p-12 text-center text-sm text-slate-500">
                  No active shop products are listed right now.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
                  {products.map((p) => {
                    const resolvedOpts = getResolvedProductOptions(p);
                    return (
                      <div key={p.id} className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden flex flex-col">
                        {p.imageUrl ? (
                          <img
                            src={p.imageUrl}
                            alt={p.name}
                            className="h-48 w-full object-cover border-b border-slate-100"
                          />
                        ) : (
                          <div className="h-48 flex items-center justify-center bg-gradient-to-br from-red-50 to-red-100/60 border-b border-slate-100">
                            <div className="w-20 h-20 rounded-2xl shadow-md bg-[#8B0000] flex items-center justify-center text-white font-serif font-bold text-xl">
                              LSU
                            </div>
                          </div>
                        )}
                        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                          <div>
                            <h3 className="font-bold text-slate-900 text-base">{p.name}</h3>
                            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{p.description}</p>
                            <p className="font-mono text-lg font-bold text-[#8B0000] mt-3 tabular-nums">
                              Rs. {p.priceLkr.toLocaleString()}
                            </p>

                            {p.variantGroups && p.variantGroups.length > 0 && (
                              <div className="mt-3.5 pt-3 border-t border-slate-100 space-y-2.5">
                                {p.variantGroups.map((group) => {
                                  const activeOpt = resolvedOpts?.[group.label] || group.options[0];
                                  return (
                                    <div key={group.label} className="space-y-1.5">
                                      <div className="text-[11px] font-semibold text-slate-700 flex items-center justify-between">
                                        <span>{group.label}</span>
                                        <span className="text-[#8B0000]">{activeOpt}</span>
                                      </div>
                                      <div className="flex flex-wrap gap-1.5">
                                        {group.options.map((opt) => {
                                          const isSelected = activeOpt === opt;
                                          return (
                                            <button
                                              key={opt}
                                              type="button"
                                              onClick={() =>
                                                setProductSelections((prev) => ({
                                                  ...prev,
                                                  [p.id]: {
                                                    ...(prev[p.id] || {}),
                                                    [group.label]: opt,
                                                  },
                                                }))
                                              }
                                              className={`min-h-[34px] px-3 py-1 rounded-lg text-[11px] font-semibold border transition ${
                                                isSelected
                                                  ? 'bg-[#8B0000] text-white border-[#8B0000] shadow-xs'
                                                  : 'bg-white text-slate-700 border-slate-200 hover:border-[#8B0000]/40 hover:text-[#8B0000]'
                                              }`}
                                            >
                                              {opt}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                          <button
                            onClick={() => addToCart(p)}
                            className="mt-4 w-full min-h-[44px] py-2.5 rounded-xl bg-lsu-gradient text-white text-xs font-semibold transition"
                          >
                            Add to Bag
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {/* SECTION 6: EVENTS (Read-Only Calendar) */}
        {activeSection === 'events' && (
          <section className="py-8 sm:py-12 lg:py-16">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-10">
              <div className="text-center max-w-2xl mx-auto">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#C62828]">Calendar 2026</p>
                <h2 className="font-serif text-2xl sm:text-4xl font-bold text-slate-900 mt-1">
                  Upcoming Events &amp; Sessions
                </h2>
                <p className="text-sm text-slate-600 mt-2">
                  Official schedule of national moots, guest lectures, and union assemblies across Colombo.
                </p>
              </div>

              <div className="flex items-center sm:justify-center gap-1.5 p-1 bg-slate-100 rounded-xl w-full sm:w-fit mx-auto overflow-x-auto no-scrollbar">
                {['All', 'Moot Court', 'Seminars', 'Socials', 'AGM'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setEventFilter(cat)}
                    className={`min-h-[40px] sm:min-h-[34px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                      eventFilter === cat ? 'bg-white text-[#8B0000] shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
                {filteredEvents.map((evt) => (
                  <div
                    key={evt.id}
                    className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden flex flex-col"
                  >
                    {evt.imageUrl && (
                      <button
                        type="button"
                        onClick={() => setReadingEvent(evt)}
                        className="w-full bg-slate-50 border-b border-slate-100 p-2.5 sm:p-3 hover:bg-slate-100/70 transition text-left"
                        title="Click to view full event notice"
                      >
                        <img
                          src={evt.imageUrl}
                          alt={evt.title}
                          className="w-full max-h-80 object-contain rounded-xl mx-auto"
                        />
                      </button>
                    )}

                    <div className="p-4 sm:p-6 flex gap-3.5 sm:gap-5 items-start flex-1">
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-lsu-gradient text-white flex flex-col items-center justify-center shrink-0">
                        <span className="text-xl sm:text-2xl font-extrabold leading-none tabular-nums">{evt.dateLabel}</span>
                        <span className="text-[10px] sm:text-[11px] font-bold tracking-widest mt-1">{evt.monthLabel}</span>
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col h-full">
                        <div className="text-xs font-semibold text-[#8B0000] mb-1">
                          {evt.category} · Capacity {evt.capacity} seats
                        </div>
                        <h3 className="font-serif text-base sm:text-lg font-bold text-slate-900">{evt.title}</h3>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          <LinkedText text={evt.description} />
                        </p>
                        <div className="text-xs text-slate-500 mt-3 space-y-1">
                          <div className="flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-[#8B0000] shrink-0" />
                            <span>{evt.timeLabel}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[#8B0000] shrink-0" />
                            <span>{evt.venue}</span>
                          </div>
                        </div>

                        {(evt.registrationUrl || evt.imageUrl) && (
                          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
                            {evt.registrationUrl && (
                              <a
                                href={evt.registrationUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-lsu-gradient text-white text-xs font-semibold shadow-xs hover:opacity-95 transition"
                              >
                                <span>Register Now</span>
                                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                              </a>
                            )}
                            {evt.imageUrl && (
                              <button
                                type="button"
                                onClick={() => setReadingEvent(evt)}
                                className="inline-flex items-center justify-center min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition"
                              >
                                View Poster
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
          </>
        )}
      </main>

      {/* FOOTER */}
      <footer className="bg-slate-900 text-slate-300 mt-12 sm:mt-16 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 sm:gap-10">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <img
                  src="/assets/aistudio/lsu_logo_87905a4d.jfif"
                  alt="Law Students' Union of Sri Lanka Official Seal"
                  className="w-11 h-11 object-contain rounded-full bg-white p-0.5 shrink-0"
                />
                <div className="font-serif font-bold text-white text-base leading-snug">
                  Law Students&apos; Union of Sri Lanka
                </div>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                The official representative body of law students at Sri Lanka Law College, committed to upholding justice, academic rigor, and student welfare since 1974.
              </p>
            </div>

            <div>
              <h4 className="text-white font-bold text-sm mb-3 sm:mb-4">Quick Links</h4>
              <ul className="space-y-1.5 text-xs">
                <li><button onClick={() => navigateTo('home')} className="py-1 hover:text-white transition">Home</button></li>
                <li><button onClick={() => navigateTo('about')} className="py-1 hover:text-white transition">About Us &amp; Committee</button></li>
                <li><button onClick={() => navigateTo('news')} className="py-1 hover:text-white transition">News &amp; Dispatches</button></li>
                <li><button onClick={() => navigateTo('publications')} className="py-1 hover:text-white transition">Publications &amp; Law Review</button></li>
                <li><button onClick={() => navigateTo('shop')} className="py-1 hover:text-white transition">Official Merchandise Shop</button></li>
                <li><button onClick={() => navigateTo('events')} className="py-1 hover:text-white transition">Events Calendar</button></li>
              </ul>
            </div>

            <div>
              <h4 className="text-white font-bold text-sm mb-3 sm:mb-4">Contact &amp; Address</h4>
              <ul className="space-y-2.5 text-xs text-slate-400">
                <li className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  Sri Lanka Law College, 244 Hulftsdorp Street, Colombo 12, Sri Lanka.
                </li>
                <li className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-red-400 shrink-0" />
                  <a href="mailto:lsu@sllc.ac.lk" className="hover:text-white transition">
                    lsu@sllc.ac.lk
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-white font-bold text-sm mb-3">Union Secretariat</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Open weekdays 09:00 AM – 04:00 PM at the Students&apos; Common Room, Sri Lanka Law College. All announcements and merchandise proceeds directly serve student welfare.
              </p>
            </div>
          </div>

          <div className="mt-10 sm:mt-12 pt-6 border-t border-slate-800 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-slate-500 text-center sm:text-left">
            <p>© 2026 Law Students&apos; Union of Sri Lanka. All rights reserved.</p>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2.5" aria-label="Official Social Media Links">
                <a
                  href="https://www.instagram.com/lsu.ig?knvt=YjV5MTc0dmg4eDgw"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  title="Instagram"
                  className="w-11 h-11 sm:w-9 sm:h-9 rounded-lg bg-slate-800 hover:bg-[#8B0000] text-slate-300 hover:text-white flex items-center justify-center transition-colors"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                  </svg>
                </a>
                <a
                  href="https://www.linkedin.com/company/law-students-union-of-sri-lanka/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="LinkedIn"
                  title="LinkedIn"
                  className="w-11 h-11 sm:w-9 sm:h-9 rounded-lg bg-slate-800 hover:bg-[#8B0000] text-slate-300 hover:text-white flex items-center justify-center transition-colors"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
                    <rect x="2" y="9" width="4" height="12" />
                    <circle cx="4" cy="4" r="2" />
                  </svg>
                </a>
                <a
                  href="https://www.facebook.com/share/1CtjjgjDAb/?mibextid=wwXIfr"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                  title="Facebook"
                  className="w-11 h-11 sm:w-9 sm:h-9 rounded-lg bg-slate-800 hover:bg-[#8B0000] text-slate-300 hover:text-white flex items-center justify-center transition-colors"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
                  </svg>
                </a>
              </div>
              {authorizedStaff && (
                <>
                  <span className="text-slate-700" aria-hidden="true">·</span>
                  <a
                    href="/admin"
                    onClick={(e) => {
                      e.preventDefault();
                      openAdminRoute();
                    }}
                    className="py-2 hover:text-white transition whitespace-nowrap"
                  >
                    Staff Admin
                  </a>
                </>
              )}
            </div>
          </div>
        </div>
      </footer>

      {/* SLIDE-OVER SHOPPING BAG DRAWER (Client-Only Estimate, Zero DB Storage) */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setCartOpen(false)} />
          <aside className="relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col z-10">
            <div className="p-4 sm:p-6 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-serif text-xl font-bold text-slate-900">Your Bag</h3>
                <p className="text-xs text-slate-500">LSU Sri Lanka Official Store</p>
              </div>
              <button
                onClick={() => setCartOpen(false)}
                aria-label="Close Bag"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3 sm:space-y-4">
              {cart.length === 0 ? (
                <div className="text-center py-12 text-slate-400">
                  <ShoppingBag className="w-10 h-10 mx-auto mb-3 opacity-40" />
                  <p className="text-sm font-medium">Your bag is empty.</p>
                </div>
              ) : (
                cart.map((item) => {
                  const optText = formatVariantSummary(item.selectedOptions);
                  return (
                    <div key={item.cartKey} className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                      <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-bold text-slate-900 truncate">{item.name}</h4>
                        {optText && (
                          <p className="text-[11px] font-semibold text-[#8B0000] mt-0.5 truncate">{optText}</p>
                        )}
                        <p className="text-xs text-slate-500 tabular-nums">
                          Rs. {item.priceLkr.toLocaleString()} each
                        </p>
                        <div className="flex items-center gap-2 mt-2.5">
                          <button
                            onClick={() =>
                              setCart((prev) =>
                                prev
                                  .map((c) => (c.cartKey === item.cartKey ? { ...c, quantity: c.quantity - 1 } : c))
                                  .filter((c) => c.quantity > 0),
                              )
                            }
                            aria-label={`Decrease quantity of ${item.name}`}
                            className="w-9 h-9 sm:w-7 sm:h-7 rounded-lg bg-white border border-slate-200 text-sm font-bold flex items-center justify-center"
                          >
                            -
                          </button>
                          <span className="text-xs font-bold w-6 text-center tabular-nums">{item.quantity}</span>
                          <button
                            onClick={() =>
                              setCart((prev) =>
                                prev.map((c) => (c.cartKey === item.cartKey ? { ...c, quantity: c.quantity + 1 } : c)),
                              )
                            }
                            aria-label={`Increase quantity of ${item.name}`}
                            className="w-9 h-9 sm:w-7 sm:h-7 rounded-lg bg-white border border-slate-200 text-sm font-bold flex items-center justify-center"
                          >
                            +
                          </button>
                        </div>
                      </div>
                      <button
                        onClick={() => setCart((prev) => prev.filter((c) => c.cartKey !== item.cartKey))}
                        className="min-h-[38px] px-2 text-xs text-red-600 font-semibold shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-4 sm:p-6 border-t border-slate-100 bg-slate-50 space-y-3">
              <div className="flex justify-between items-center text-sm">
                <span className="text-slate-600 font-medium">Subtotal</span>
                <span className="font-mono text-lg font-bold text-[#8B0000] tabular-nums">
                  Rs. {cartSubtotal.toLocaleString()}.00
                </span>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Complete your order by uploading your Bank Of Ceylon deposit slip.
              </p>
              {cart.length > 0 && (
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      setCheckoutModalOpen(true);
                    }}
                    className="w-full min-h-[44px] py-3 rounded-xl bg-[#8B0000] hover:bg-[#6b0000] text-white font-bold text-xs shadow-md shadow-red-900/20 flex items-center justify-center gap-2 transition"
                  >
                    Proceed to Checkout
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCart([])}
                    className="w-full min-h-[40px] py-2 rounded-xl border border-slate-200 bg-white text-slate-600 font-semibold text-xs hover:bg-slate-100 transition"
                  >
                    Clear Bag
                  </button>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* PAYHERE CHECKOUT MODAL */}
      <PayHereCheckoutModal
        isOpen={checkoutModalOpen}
        onClose={() => setCheckoutModalOpen(false)}
        cart={cart}
        onOrderCompleted={(order) => {
          setCart([]);
          showToast(`Order ${order.orderNumber} successfully verified & completed!`, 'success');
        }}
      />


      {/* PUBLICATION PREVIEW MODAL */}
      {previewPub && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-2xl w-full shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden">
            <div className="px-4 sm:px-8 py-4 border-b border-slate-100 flex items-center justify-between gap-4 shrink-0">
              <div className="text-xs font-semibold text-[#8B0000] truncate">
                {previewPub.category} · {previewPub.publishedLabel}
              </div>
              <button
                onClick={() => setPreviewPub(null)}
                aria-label="Close publication preview"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 text-slate-500 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 sm:p-8 flex-1 overflow-y-auto space-y-5">
              <div>
                <h3 className="font-serif text-xl sm:text-3xl font-bold text-slate-900 mb-2">{previewPub.title}</h3>
                <p className="text-xs text-slate-500">
                  By {previewPub.authorName} · {previewPub.readTime}
                </p>
              </div>
              {previewPub.imageUrl && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2 sm:p-3">
                  <img
                    src={previewPub.imageUrl}
                    alt={previewPub.title}
                    className="w-full h-auto max-h-[50dvh] object-contain rounded-xl mx-auto"
                  />
                </div>
              )}
              <div className="text-sm text-slate-700 leading-relaxed space-y-3 border-t border-slate-100 pt-5">
                <p className="whitespace-pre-line">
                  <LinkedText text={previewPub.excerpt} />
                </p>
                <p className="text-slate-500 italic">
                  Download the PDF edition below to view complete citations, footnotes, and OSCOLA references.
                </p>
              </div>
            </div>
            <div className="px-4 sm:px-8 py-3.5 border-t border-slate-100 bg-slate-50/70 flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 shrink-0">
              <button
                onClick={() => setPreviewPub(null)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold"
              >
                Close
              </button>
              <button
                onClick={() => handleDownloadPublication(previewPub)}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-lsu-gradient text-white text-sm font-semibold"
              >
                Download Full PDF
              </button>
            </div>
          </div>
        </div>
      )}
      {/* OFFICIAL NOTICE READER MODAL */}
      {readingNotice && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/65 backdrop-blur-sm">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-3xl w-full shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden">
            <div className="px-4 sm:px-8 py-4 border-b border-slate-100 flex justify-between items-start gap-4 shrink-0">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#8B0000]">
                  {readingNotice.category} · Official Notice
                  {readingNotice.publishedAt &&
                    ` · ${new Date(readingNotice.publishedAt).toLocaleDateString('en-LK', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}`}
                </div>
                <h3 className="font-serif text-lg sm:text-2xl font-bold text-slate-900 mt-1 leading-snug">
                  {readingNotice.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReadingNotice(null)}
                aria-label="Close notice"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 text-slate-500 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-8 flex-1 overflow-y-auto space-y-5">
              {readingNotice.imageUrl && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2 sm:p-3">
                  <img
                    src={readingNotice.imageUrl}
                    alt={readingNotice.title}
                    className="w-full h-auto max-h-[65dvh] object-contain rounded-xl mx-auto"
                  />
                </div>
              )}

              <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-line border-t border-slate-100 pt-4">
                <LinkedText text={readingNotice.body} />
              </div>
            </div>

            <div className="px-4 sm:px-8 py-3.5 border-t border-slate-100 bg-slate-50/70 flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 shrink-0">
              {readingNotice.imageUrl && (
                <a
                  href={readingNotice.imageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition flex items-center justify-center"
                >
                  Open Full Resolution Image
                </a>
              )}
              <button
                type="button"
                onClick={() => setReadingNotice(null)}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-lsu-gradient text-white text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EVENT POSTER & REGISTRATION MODAL */}
      {readingEvent && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/65 backdrop-blur-sm">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-3xl w-full shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden">
            <div className="px-4 sm:px-8 py-4 border-b border-slate-100 flex justify-between items-start gap-4 shrink-0">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#8B0000]">
                  {readingEvent.category} · {readingEvent.dateLabel} {readingEvent.monthLabel} · {readingEvent.status}
                </div>
                <h3 className="font-serif text-lg sm:text-2xl font-bold text-slate-900 mt-1 leading-snug">
                  {readingEvent.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReadingEvent(null)}
                aria-label="Close event notice"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 text-slate-500 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-8 flex-1 overflow-y-auto space-y-5">
              {readingEvent.imageUrl && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2 sm:p-3">
                  <img
                    src={readingEvent.imageUrl}
                    alt={readingEvent.title}
                    className="w-full h-auto max-h-[65dvh] object-contain rounded-xl mx-auto"
                  />
                </div>
              )}

              <div className="text-xs text-slate-600 flex flex-wrap gap-x-6 gap-y-2">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#8B0000]" />
                  {readingEvent.timeLabel}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#8B0000]" />
                  {readingEvent.venue}
                </span>
                <span>Capacity: {readingEvent.capacity} seats</span>
              </div>

              <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-line border-t border-slate-100 pt-4">
                <LinkedText text={readingEvent.description} />
              </div>
            </div>

            <div className="px-4 sm:px-8 py-3.5 border-t border-slate-100 bg-slate-50/70 flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 shrink-0">
              {readingEvent.imageUrl && (
                <a
                  href={readingEvent.imageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition flex items-center justify-center"
                >
                  Open Full Image
                </a>
              )}
              {readingEvent.registrationUrl && (
                <a
                  href={readingEvent.registrationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-lsu-gradient text-white text-xs font-semibold transition flex items-center justify-center gap-1.5"
                >
                  <span>Register Now</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={() => setReadingEvent(null)}
                className="min-h-[44px] px-6 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
