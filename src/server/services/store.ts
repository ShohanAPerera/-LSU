import fs from 'node:fs';
import path from 'node:path';
import {
  StaffRole,
  type ArticleRecord,
  type CommitteeMemberRecord,
  type EventRecord,
  type NoticeRecord,
  type ProductRecord,
  type PublicationRecord,
  type ShopOrderRecord,
  type StaffUserRecord,
  type TransparencyDocRecord,
} from '../types/domain.ts';

interface PersistedRbacState {
  staffUsers: StaffUserRecord[];
  articles: ArticleRecord[];
  products: ProductRecord[];
  events?: EventRecord[];
  notices?: NoticeRecord[];
  publications?: PublicationRecord[];
  orders?: ShopOrderRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'rbac-store.json');

class LsuDataStore {
  public staffUsers = new Map<string, StaffUserRecord>();
  public articles = new Map<string, ArticleRecord>();
  public products = new Map<string, ProductRecord>();
  public orders = new Map<string, ShopOrderRecord>();

  // Read-only static union catalog (no visitor writes)
  public notices = new Map<string, NoticeRecord>();
  public committee = new Map<string, CommitteeMemberRecord>();
  public transparencyDocs = new Map<string, TransparencyDocRecord>();
  public publications = new Map<string, PublicationRecord>();
  public events = new Map<string, EventRecord>();

  constructor() {
    this.seedPublicCatalog();
    this.loadOrSeedRbacDatabase();
  }

  public persist(): void {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const payload: PersistedRbacState = {
      staffUsers: Array.from(this.staffUsers.values()),
      articles: Array.from(this.articles.values()),
      products: Array.from(this.products.values()),
      events: Array.from(this.events.values()),
      notices: Array.from(this.notices.values()),
      publications: Array.from(this.publications.values()),
      orders: Array.from(this.orders.values()),
    };
    const tmpPath = `${DATA_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmpPath, DATA_FILE);
  }

  public findOrderByIdOrNumber(identifier: string): ShopOrderRecord | undefined {
    const trimmed = identifier.trim();
    if (this.orders.has(trimmed)) {
      return this.orders.get(trimmed);
    }
    for (const order of this.orders.values()) {
      if (order.orderNumber === trimmed) {
        return order;
      }
    }
    return undefined;
  }

  public findStaffByEmail(email: string): StaffUserRecord | undefined {
    const normalized = email.trim().toLowerCase();
    for (const staff of this.staffUsers.values()) {
      if (staff.email.toLowerCase() === normalized) {
        return staff;
      }
    }
    return undefined;
  }

  public findArticleBySlug(slug: string): ArticleRecord | undefined {
    const normalized = slug.trim().toLowerCase();
    for (const article of this.articles.values()) {
      if (article.slug.toLowerCase() === normalized) {
        return article;
      }
    }
    return undefined;
  }

  private loadOrSeedRbacDatabase(): void {
    if (fs.existsSync(DATA_FILE)) {
      try {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistedRbacState>;
        if (Array.isArray(parsed.staffUsers)) {
          parsed.staffUsers.forEach((s) => this.staffUsers.set(s.id, { ...s, email: s.email.toLowerCase() }));
        }
        if (Array.isArray(parsed.articles)) {
          parsed.articles.forEach((a) => this.articles.set(a.id, a));
        }
        if (Array.isArray(parsed.products)) {
          parsed.products.forEach((p) => this.products.set(p.id, p));
        }
        if (Array.isArray(parsed.events)) {
          this.events.clear();
          parsed.events.forEach((e) =>
            this.events.set(e.id, { ...e, isPublished: e.isPublished ?? true }),
          );
        }
        if (Array.isArray(parsed.notices)) {
          this.notices.clear();
          parsed.notices.forEach((n) =>
            this.notices.set(n.id, { ...n, isPublished: n.isPublished ?? true }),
          );
        }
        if (Array.isArray(parsed.publications)) {
          this.publications.clear();
          parsed.publications.forEach((p) => {
            const rawCat = String(p.category);
            if (rawCat === 'Past Papers' || rawCat === 'Newsletters') return;
            const migratedCat: PublicationRecord['category'] =
              rawCat === 'Case Notes'
                ? 'Union Notes'
                : (rawCat as PublicationRecord['category']);
            this.publications.set(p.id, {
              ...p,
              category: migratedCat,
              isPublished: p.isPublished ?? true,
            });
          });
        }
        if (Array.isArray(parsed.orders)) {
          this.orders.clear();
          parsed.orders.forEach((o) => this.orders.set(o.id, o));
        }
        // Guarantee root admin allowlist record always exists and is active
        const rootAdmin = this.findStaffByEmail('shoanuperera@gmail.com');
        if (!rootAdmin) {
          this.seedInitialAdmin();
          this.persist();
        } else if (rootAdmin.isBlocked || rootAdmin.role !== StaffRole.ADMIN) {
          rootAdmin.isBlocked = false;
          rootAdmin.role = StaffRole.ADMIN;
          rootAdmin.updatedAt = new Date().toISOString();
          this.persist();
        }
        return;
      } catch (err) {
        console.warn('Could not parse existing rbac-store.json, reseeding defaults:', err);
      }
    }

    this.seedInitialAdmin();
    this.seedInitialArticles();
    this.seedInitialProducts();
    this.persist();
  }

  private seedInitialAdmin(): void {
    const now = new Date().toISOString();
    const adminUser: StaffUserRecord = {
      id: 'staff_admin_1',
      email: 'shoanuperera@gmail.com',
      name: 'Shoanu Perera',
      role: StaffRole.ADMIN,
      isBlocked: false,
      createdAt: now,
      updatedAt: now,
    };
    this.staffUsers.set(adminUser.id, adminUser);
  }

  private seedInitialArticles(): void {
    const articlesSeed: ArticleRecord[] = [
      {
        id: 'art_1',
        title: 'National Moot Court Championship 2026 Opens Registrations at Hulftsdorp',
        slug: 'national-moot-court-championship-2026',
        content:
          "The Law Students' Union of Sri Lanka has officially opened team nominations for the 2026 National Moot Court Competition. Rounds will be presided over by sitting Justices of the Court of Appeal and senior President's Counsel at the Sri Lanka Law College Main Auditorium.\n\nParticipating counsel from all recognized legal faculties across Sri Lanka will argue constitutional and commercial arbitration memorials over three days of oral advocacy.",
        imageUrl: '/assets/aistudio/WhatsApp_Image_2026-12-18_at_10.09.55_987a5cc1.jpeg',
        isPublished: true,
        publishedAt: '2026-12-10T09:00:00.000Z',
        authorId: 'staff_admin_1',
      },
      {
        id: 'art_2',
        title: 'Free Pro-Bono Legal Aid & Constitutional Literacy Clinic in Colombo 12',
        slug: 'pro-bono-legal-aid-clinic-colombo',
        content:
          "Senior final-year law students, supervised by alumni practitioners, concluded the fourth quarterly Pro-Bono Legal Aid Clinic at Hulftsdorp. Over 140 community members received free guidance on fundamental rights petitions, labour tribunal procedures, and consumer protection.\n\nThe LSU Social & Welfare Committee continues to coordinate monthly outreach clinics across provincial centres.",
        imageUrl: '/assets/aistudio/WhatsApp_Image_2026-12-18_at_10.09.58_86c28907.jpeg',
        isPublished: true,
        publishedAt: '2026-12-04T11:30:00.000Z',
        authorId: 'staff_admin_1',
      },
      {
        id: 'art_3',
        title: 'LSU Editorial Board Invites Submissions for Law Review Vol. XXIX',
        slug: 'lsu-law-review-vol-xxix-call-for-papers',
        content:
          "The Editorial Board of the Sri Lanka Law Students' Review invites original union notes, legislative critiques, and peer-reviewed essays for Volume XXIX. Priority themes include digital privacy statutes, maritime commerce, and public law remedies.\n\nManuscripts formatted in OSCOLA may be submitted directly to the Editorial Desk before the upcoming semester deadline.",
        imageUrl: null,
        isPublished: true,
        publishedAt: '2026-11-22T08:15:00.000Z',
        authorId: 'staff_admin_1',
      },
      {
        id: 'art_draft_1',
        title: 'Draft: Preliminary Year Orientation & Library Schedule 2027',
        slug: 'preliminary-year-orientation-schedule-2027',
        content:
          'Internal draft prepared by the Editorial team ahead of the 2027 orientation timetable announcement.',
        imageUrl: null,
        isPublished: false,
        publishedAt: null,
        authorId: 'staff_admin_1',
      },
    ];
    articlesSeed.forEach((a) => this.articles.set(a.id, a));
  }

  private seedInitialProducts(): void {
    const productsSeed: ProductRecord[] = [
      {
        id: 'prod_1',
        name: 'LSU Official Crimson Hoodie',
        description: 'Heavyweight 360gsm brushed cotton hoodie embroidered with the Hulftsdorf Law Crest.',
        priceLkr: 4800,
        imageUrl: null,
        isActive: true,
        createdById: 'staff_admin_1',
      },
      {
        id: 'prod_2',
        name: 'Law College Embroidered Polo',
        description: 'Breathable pique cotton polo with subtle gold scales emblem.',
        priceLkr: 2950,
        imageUrl: null,
        isActive: true,
        createdById: 'staff_admin_1',
      },
      {
        id: 'prod_3',
        name: 'Golden Scales Lapel Pin',
        description: 'Precision-cast brass lapel pin for court attire and moot court appearances.',
        priceLkr: 850,
        imageUrl: null,
        isActive: true,
        createdById: 'staff_admin_1',
      },
      {
        id: 'prod_4',
        name: 'Hulftsdorf Leather-Bound Notebook',
        description: '200-page archival ivory ruled journal embossed with the LSU crest.',
        priceLkr: 1650,
        imageUrl: null,
        isActive: true,
        createdById: 'staff_admin_1',
      },
      {
        id: 'prod_5',
        name: 'LSU Canvas Tote Bag',
        description: 'Reinforced heavy canvas tote engineered to carry statute volumes and laptops.',
        priceLkr: 1200,
        imageUrl: null,
        isActive: true,
        createdById: 'staff_admin_1',
      },
      {
        id: 'prod_6',
        name: 'Sri Lanka Moot Court Handbook',
        description: 'Comprehensive memorial drafting, OSCOLA citation, and oral advocacy handbook.',
        priceLkr: 2200,
        imageUrl: null,
        isActive: true,
        createdById: 'staff_admin_1',
      },
    ];
    productsSeed.forEach((p) => this.products.set(p.id, p));
  }

  private seedPublicCatalog(): void {
    const now = new Date().toISOString();

    // 1. Executive Committee Directory (2027)
    const committeeSeed: CommitteeMemberRecord[] = [
      {
        id: 'cm_1',
        name: 'Hirun Matheesha',
        role: { en: 'President' },
        officialEmail: 'president@lsusrilanka.lk',
        initials: 'HM',
        avatarUrl: '/assets/aistudio/committee/01_hirun_matheesha.png',
        termYear: '2027',
        orderIndex: 1,
      },
      {
        id: 'cm_2',
        name: 'Ramitha Siriwardena',
        role: { en: 'Vice President' },
        officialEmail: 'vp@lsusrilanka.lk',
        initials: 'RS',
        avatarUrl: '/assets/aistudio/committee/02_ramitha_siriwardena.png',
        termYear: '2027',
        orderIndex: 2,
      },
      {
        id: 'cm_3',
        name: 'Themiya Thalwaththa',
        role: { en: 'General Secretary' },
        officialEmail: 'secretary@lsusrilanka.lk',
        initials: 'TT',
        avatarUrl: '/assets/aistudio/committee/03_themiya_thalwaththa.png',
        termYear: '2027',
        orderIndex: 3,
      },
      {
        id: 'cm_4',
        name: 'Manoharan Gajanan',
        role: { en: 'Junior Treasurer' },
        officialEmail: 'treasurer@lsusrilanka.lk',
        initials: 'MG',
        avatarUrl: '/assets/aistudio/committee/04_manoharan_gajanan.png',
        termYear: '2027',
        orderIndex: 4,
      },
      {
        id: 'cm_5',
        name: 'Thilakshi Perera',
        role: { en: 'Education Secretary' },
        officialEmail: 'education@lsusrilanka.lk',
        initials: 'TP',
        avatarUrl: '/assets/aistudio/committee/05_thilakshi_perera.png',
        termYear: '2027',
        orderIndex: 5,
      },
      {
        id: 'cm_6',
        name: 'Sahan Thennakoon',
        role: { en: 'Asst. Secretary' },
        officialEmail: 'asst.secretary@lsusrilanka.lk',
        initials: 'ST',
        avatarUrl: '/assets/aistudio/committee/06_sahan_thennakoon.png',
        termYear: '2027',
        orderIndex: 6,
      },
      {
        id: 'cm_7',
        name: 'Kanishka Srimal',
        role: { en: 'Social & Welfare Secretary' },
        officialEmail: 'welfare@lsusrilanka.lk',
        initials: 'KS',
        avatarUrl: '/assets/aistudio/committee/07_kanishka_srimal.png',
        termYear: '2027',
        orderIndex: 7,
      },
      {
        id: 'cm_8',
        name: 'Hesara Wijesinghe',
        role: { en: 'Editor' },
        officialEmail: 'editor@lsusrilanka.lk',
        initials: 'HW',
        avatarUrl: '/assets/aistudio/committee/08_hesara_wijesinghe.png',
        termYear: '2027',
        orderIndex: 8,
      },
      {
        id: 'cm_9',
        name: 'Thinal Dilmith',
        role: { en: 'Business Manager' },
        officialEmail: 'business@lsusrilanka.lk',
        initials: 'TD',
        avatarUrl: '/assets/aistudio/committee/09_thinal_dilmith.png',
        termYear: '2027',
        orderIndex: 9,
      },
      {
        id: 'cm_10',
        name: 'Sahan Senevirathne',
        role: { en: 'Sports Secretary' },
        officialEmail: 'sports@lsusrilanka.lk',
        initials: 'SS',
        avatarUrl: '/assets/aistudio/committee/10_sahan_senevirathne.png',
        termYear: '2027',
        orderIndex: 10,
      },
      {
        id: 'cm_11',
        name: 'Thushani Gangaderan',
        role: { en: 'Asst. Education Secretary' },
        officialEmail: 'asst.education@lsusrilanka.lk',
        initials: 'TG',
        avatarUrl: '/assets/aistudio/committee/11_thushani_gangaderan.png',
        termYear: '2027',
        orderIndex: 11,
      },
      {
        id: 'cm_12',
        name: 'Ravindu Chamodya',
        role: { en: 'Editorial Assistant' },
        officialEmail: 'editorial.asst@lsusrilanka.lk',
        initials: 'RC',
        avatarUrl: '/assets/aistudio/committee/12_ravindu_chamodya.png',
        termYear: '2027',
        orderIndex: 12,
      },
      {
        id: 'cm_13',
        name: 'Chethaka Jayarathna',
        role: { en: 'Asst. Sports Secretary' },
        officialEmail: 'asst.sports@lsusrilanka.lk',
        initials: 'CJ',
        avatarUrl: '/assets/aistudio/committee/13_chethaka_jayarathna.png',
        termYear: '2027',
        orderIndex: 13,
      },
      {
        id: 'cm_14',
        name: 'Shohan Perera',
        role: { en: 'Committee Member (Male)' },
        officialEmail: 'committee.male@lsusrilanka.lk',
        initials: 'SP',
        avatarUrl: '/assets/aistudio/committee/14_shohan_perera.png',
        termYear: '2027',
        orderIndex: 14,
      },
      {
        id: 'cm_15',
        name: 'Sajagee Thavapakkiaraja',
        role: { en: 'Committee Member (Female)' },
        officialEmail: 'committee.female@lsusrilanka.lk',
        initials: 'ST',
        avatarUrl: '/assets/aistudio/committee/15_sajagee_thavapakkiaraja.png',
        termYear: '2027',
        orderIndex: 15,
      },
    ];
    committeeSeed.forEach((c) => this.committee.set(c.id, c));

    // 2. Public Notices
    const noticeSeed: NoticeRecord[] = [
      {
        id: 'notice_agm_2026',
        slug: 'annual-general-meeting-2026',
        category: 'ELECTION',
        status: 'PUBLISHED',
        isPublished: true,
        title: { en: 'Annual General Meeting 2026 & Nomination Guidelines' },
        body: {
          en: 'Official notice & nomination guidelines are now live for the 2026 Annual General Meeting at the Main Auditorium, Sri Lanka Law College.',
        },
        publishedAt: now,
      },
      {
        id: 'notice_exam_2026',
        slug: 'preliminary-exam-timetable-circular',
        category: 'CIRCULAR',
        status: 'PUBLISHED',
        isPublished: true,
        title: { en: 'Preliminary & Intermediate Exam Timetable Circular' },
        body: {
          en: 'Examination schedules and hall allocation circulars are published at the Sri Lanka Law College Notice Board.',
        },
        publishedAt: now,
      },
    ];
    noticeSeed.forEach((n) => this.notices.set(n.id, n));

    // 3. Transparency Hub Documents
    const transparencySeed: TransparencyDocRecord[] = [
      {
        id: 'doc_constitution_2026',
        title: { en: 'LSU Sri Lanka Constitution (2026 Amended Charter)' },
        docType: 'CONSTITUTION',
        fiscalYear: '2026',
        fileKey: 'transparency/LSU_Constitution_2026.pdf',
        publishedAt: now,
      },
      {
        id: 'doc_finance_q3_2026',
        title: { en: 'Q3 2026 Financial Summary & Welfare Scholarship Ledger' },
        docType: 'FINANCIAL_SUMMARY',
        fiscalYear: '2025/2026',
        fileKey: 'transparency/LSU_Finance_Q3_2026.pdf',
        publishedAt: now,
      },
    ];
    transparencySeed.forEach((d) => this.transparencyDocs.set(d.id, d));

    // 4. Open-Access Publications
    const pubSeed: PublicationRecord[] = [
      {
        id: 'pub_sllsr_28',
        slug: 'sllsr-vol-28',
        category: 'Law Reviews',
        accessLevel: 'FREE',
        status: 'PUBLISHED',
        isPublished: true,
        isFeatured: true,
        title: { en: "Sri Lanka Law Students' Review — Vol. XXVIII" },
        excerpt: {
          en: 'Comprehensive peer-reviewed analysis of constitutional amendments, digital rights, and arbitration practice in Sri Lanka.',
        },
        authorName: 'LSU Editorial Board',
        readTime: '18 min read',
        publishedLabel: 'Oct 2026',
        pdfKey: 'publications/SLLSR_Vol_28.pdf',
        downloadCount: 412,
      },
      {
        id: 'pub_fr_jurisprudence',
        slug: 'fundamental-rights-jurisprudence-2026',
        category: 'Union Notes',
        accessLevel: 'FREE',
        status: 'PUBLISHED',
        isPublished: true,
        title: { en: 'Recent Developments in Fundamental Rights Jurisprudence' },
        excerpt: {
          en: 'A critical review of landmark Supreme Court determinations concerning Article 12(1) equality guarantees.',
        },
        authorName: 'Nethmi Senanayake',
        readTime: '7 min read',
        publishedLabel: 'Nov 2026',
        pdfKey: 'publications/FR_Jurisprudence_2026.pdf',
        downloadCount: 289,
      },
      {
        id: 'pub_ai_ip',
        slug: 'ai-liability-ip-south-asia',
        category: 'Law Reviews',
        accessLevel: 'FREE',
        status: 'PUBLISHED',
        isPublished: true,
        title: { en: 'AI Liability & Intellectual Property in South Asia' },
        excerpt: {
          en: "Evaluating statutory gaps in Sri Lanka's Intellectual Property Act regarding generative AI outputs.",
        },
        authorName: 'Roshan Fernando',
        readTime: '12 min read',
        publishedLabel: 'Sep 2026',
        pdfKey: 'publications/AI_IP_South_Asia.pdf',
        downloadCount: 175,
      },
      {
        id: 'pub_contract_compendium',
        slug: 'intermediate-contract-case-compendium',
        category: 'Union Notes',
        accessLevel: 'FREE',
        status: 'PUBLISHED',
        isPublished: true,
        title: { en: 'Intermediate Year — Law of Contract Case Compendium' },
        excerpt: {
          en: 'Essential Roman-Dutch and English law precedents summarized for exam preparation.',
        },
        authorName: 'Academic Committee',
        readTime: '10 min read',
        publishedLabel: 'Aug 2026',
        pdfKey: 'publications/Contract_Compendium_2026.pdf',
        downloadCount: 511,
      },
    ];
    pubSeed.forEach((p) => this.publications.set(p.id, p));

    // 5. Public Events Calendar
    const eventsSeed: EventRecord[] = [
      {
        id: 'evt_agm_2026',
        slug: 'annual-general-meeting-2026',
        category: 'AGM',
        status: 'UPCOMING',
        isPublished: true,
        title: { en: 'Annual General Meeting (AGM) 2026' },
        description: {
          en: 'Election of the new Executive Committee, annual financial report presentation, and union policy amendments.',
        },
        eventDateIso: '2026-12-28T09:30:00+05:30',
        dateLabel: '28',
        monthLabel: 'DEC',
        timeLabel: '09:30 AM – 01:00 PM',
        venue: { en: 'Main Auditorium, Sri Lanka Law College, Colombo 12' },
        capacity: 300,
      },
      {
        id: 'evt_moot_2026',
        slug: 'national-moot-court-competition-2026',
        category: 'Moot Court',
        status: 'UPCOMING',
        isPublished: true,
        title: { en: 'National Moot Court Competition 2026' },
        description: {
          en: "Sri Lanka's premier inter-university advocacy competition judged by sitting Justices and President's Counsel.",
        },
        eventDateIso: '2027-01-16T08:30:00+05:30',
        dateLabel: '16',
        monthLabel: 'JAN',
        timeLabel: '08:30 AM – 05:30 PM',
        venue: { en: 'Supreme Court Complex & Law College, Hulftsdorp' },
        capacity: 220,
      },
      {
        id: 'evt_arbitration_2026',
        slug: 'seminar-commercial-arbitration',
        category: 'Seminars',
        status: 'UPCOMING',
        isPublished: true,
        title: { en: 'Seminar: Mastering Commercial Arbitration' },
        description: {
          en: 'An interactive workshop led by senior practitioners exploring domestic and international arbitration practice.',
        },
        eventDateIso: '2027-01-24T15:00:00+05:30',
        dateLabel: '24',
        monthLabel: 'JAN',
        timeLabel: '03:00 PM – 05:00 PM',
        venue: { en: 'Lecture Hall 01, Sri Lanka Law College' },
        capacity: 120,
      },
      {
        id: 'evt_lawyers_night',
        slug: 'lawyers-night-fellowship-dinner',
        category: 'Socials',
        status: 'UPCOMING',
        isPublished: true,
        title: { en: "Lawyers' Night & Annual Fellowship Dinner" },
        description: {
          en: 'An evening of networking, cultural performances, and celebration uniting students, alumni, and faculty.',
        },
        eventDateIso: '2027-02-07T19:00:00+05:30',
        dateLabel: '07',
        monthLabel: 'FEB',
        timeLabel: '07:00 PM Onwards',
        venue: { en: 'Galle Face Hotel, Colombo 03' },
        capacity: 350,
      },
    ];
    eventsSeed.forEach((e) => this.events.set(e.id, e));
  }
}

export const store = new LsuDataStore();
