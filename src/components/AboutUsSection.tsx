import { useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  Briefcase,
  Download,
  Globe,
  Landmark,
  Megaphone,
  Scale,
  Users,
} from 'lucide-react';
import type { CommitteeMemberDto, TransparencyDocDto } from '../lib/apiClient.ts';

function ArchivalImage({
  src,
  alt,
  aspectClass = 'aspect-[4/3]',
  fitClass = 'object-contain',
  bgClass = 'bg-white',
  fallbackTitle,
}: {
  src: string;
  alt: string;
  aspectClass?: string;
  fitClass?: string;
  bgClass?: string;
  fallbackTitle: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`w-full ${aspectClass} rounded-2xl bg-gradient-to-br from-[#FFF8F8] via-white to-[#FEF2F2] border border-red-900/15 flex flex-col items-center justify-center p-6 text-center`}
      >
        <Landmark className="w-8 h-8 text-[#8B0000]/70 mb-2" />
        <p className="font-serif text-sm font-semibold text-slate-800">{fallbackTitle}</p>
      </div>
    );
  }

  return (
    <div className={`w-full ${aspectClass} rounded-2xl ${bgClass} overflow-hidden border border-slate-200/80`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full ${fitClass}`}
      />
    </div>
  );
}

function CommitteeAvatar({
  avatarUrl,
  name,
  initials,
}: {
  avatarUrl?: string;
  name: string;
  initials: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!avatarUrl || failed) {
    return (
      <div className="w-16 h-16 rounded-full bg-lsu-gradient text-white font-serif font-bold text-lg flex items-center justify-center shrink-0 shadow-sm">
        {initials}
      </div>
    );
  }

  return (
    <div className="w-16 h-16 rounded-full bg-white border border-red-900/15 overflow-hidden shrink-0 shadow-sm">
      <img
        src={avatarUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover object-top scale-[1.03]"
      />
    </div>
  );
}

interface AboutUsSectionProps {
  committee: CommitteeMemberDto[];
  transparencyDocs: TransparencyDocDto[];
  onNavigate: (section: 'home' | 'about' | 'publications' | 'shop' | 'events') => void;
}

const HISTORY_MILESTONES = [
  {
    era: '1894',
    title: 'Founding Under Sir Ponnambalam Ramanathan',
    description:
      "The origins of the Law Students' Union date back to 1894, when it was established under the presidency of Sir Ponnambalam Ramanathan, a prominent figure in Sri Lanka's legal and public life.",
  },
  {
    era: 'Evolution',
    title: 'Transition to Student-Led Self-Governance',
    description:
      'Initially guided by senior members of the legal profession, the Union gradually evolved into a student-led institution. This transition marked an important development in its history, strengthening student participation, representation and self-governance.',
  },
  {
    era: 'Growth',
    title: 'Growing Alongside Sri Lanka Law College',
    description:
      'Over the years, the Union has developed alongside Sri Lanka Law College, adapting to the changing needs and aspirations of successive generations of law students. Its institutional journey reflects a continuing commitment to student welfare, academic development, leadership and the advancement of legal education.',
  },
  {
    era: 'Present Day',
    title: 'A Living Pillar of the Law College Community',
    description:
      "Today, the Law Students' Union of Sri Lanka remains an important part of the Law College community, carrying forward a legacy established by generations of students and legal professionals.",
  },
] as const;

const CORE_COMMITMENTS = [
  {
    id: 'representation',
    icon: Users,
    title: 'Student Representation and Welfare',
    description:
      'Providing a collective voice for law students, promoting student welfare and facilitating constructive engagement on matters affecting the student community.',
    wide: false,
  },
  {
    id: 'academic',
    icon: BookOpen,
    title: 'Academic Excellence and Knowledge Sharing',
    description:
      'Encouraging legal research, intellectual discussion, academic collaboration and access to educational resources.',
    wide: false,
  },
  {
    id: 'professional',
    icon: Briefcase,
    title: 'Professional Development',
    description:
      'Creating opportunities for students to engage with the judiciary, legal practitioners, academics, policymakers and other professionals.',
    wide: false,
  },
  {
    id: 'leadership',
    icon: Megaphone,
    title: 'Leadership and Participation',
    description:
      'Developing leadership, teamwork, communication, advocacy and organisational skills through meaningful student participation.',
    wide: false,
  },
  {
    id: 'community',
    icon: Globe,
    title: 'Community and National Engagement',
    description:
      'Encouraging law students to engage with contemporary legal, social and public policy issues and recognise their responsibilities towards society.',
    wide: true,
  },
] as const;

export function AboutUsSection({ committee, transparencyDocs, onNavigate }: AboutUsSectionProps) {
  return (
    <div>
      {/* 1. HERO SECTION */}
      <section className="relative bg-white hero-pattern border-b border-slate-100 overflow-hidden">
        <div className="absolute -top-32 -right-32 w-[500px] h-[500px] rounded-full bg-gradient-to-br from-red-200/30 via-red-100/15 to-transparent blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 -left-20 w-[360px] h-[360px] rounded-full bg-gradient-to-tr from-red-100/30 to-transparent blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-14 lg:py-20 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-7 space-y-5 sm:space-y-6">
              <p className="text-xs font-semibold tracking-wider uppercase text-[#8B0000]">
                Official Representative Body · Established 1894
              </p>

              <h1 className="font-serif text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.08] text-balance">
                The Law Students’ Union <span className="text-lsu-gradient">of Sri Lanka</span>
              </h1>

              <p className="font-serif italic text-base sm:text-xl text-[#8B0000] font-medium leading-relaxed py-3 border-y border-red-900/15">
                A Legacy of Representation. A Tradition of Leadership. A Commitment to the Future.
              </p>

              <div className="space-y-4 text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                <p>
                  Established in 1894, the Law Students’ Union of Sri Lanka (LSU) is one of the longstanding student institutions associated with Sri Lanka Law College. For more than a century, the Union has served as a platform for student representation, leadership, academic engagement and the development of future members of the legal profession.
                </p>
                <p>
                  Rooted in a history that spans generations, the Union continues to bring law students together, represent their collective interests and create opportunities for academic, professional, social and personal development.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-4 pt-2">
                <a
                  href="#about-history"
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 sm:px-7 py-3 rounded-full bg-lsu-gradient text-white text-sm font-semibold shadow-md whitespace-nowrap shrink-0 transition"
                >
                  <span>Explore Our History</span>
                  <ArrowDown className="w-4 h-4" />
                </a>
                <a
                  href="#about-commitments"
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 sm:px-7 py-3 rounded-full bg-white text-[#8B0000] border border-[#8B0000]/25 hover:border-[#8B0000] hover:bg-red-50/40 text-sm font-semibold whitespace-nowrap shrink-0 transition"
                >
                  <span>Our Core Commitments</span>
                </a>
              </div>
            </div>

            {/* Right Institutional Emblem Frame */}
            <div className="lg:col-span-5">
              <div className="relative rounded-3xl bg-gradient-to-br from-[#FFF8F8] via-white to-[#FEF2F2] border border-red-900/15 shadow-xl p-6 sm:p-8 lg:p-10 sm:aspect-[4/5] flex flex-col items-center justify-between gap-6 sm:gap-4 text-center overflow-hidden">
                <div className="w-full flex items-center justify-between text-[11px] font-mono uppercase tracking-widest text-[#8B0000]/80 border-b border-red-900/10 pb-3">
                  <span>Hulftsdorp · Colombo 12</span>
                  <span>Est. 1894</span>
                </div>

                <div className="my-auto flex flex-col items-center space-y-4 sm:space-y-5">
                  <div className="relative p-3 sm:p-4 rounded-full bg-white shadow-[0_18px_40px_rgba(139,0,0,0.12)] border border-red-900/10">
                    <img
                      src="/assets/aistudio/lsu_logo_87905a4d.jfif"
                      alt="Law Students' Union of Sri Lanka Official Fiat Justitia Seal"
                      className="w-32 h-32 sm:w-40 sm:h-40 lg:w-48 lg:h-48 object-contain rounded-full"
                    />
                  </div>
                  <div className="space-y-1.5 max-w-xs">
                    <p className="font-serif text-lg sm:text-xl font-bold text-slate-900">Sri Lanka Law College</p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Over 130 years of student advocacy, constitutional literacy, and legal leadership.
                    </p>
                  </div>
                </div>

                <div className="w-full pt-3 border-t border-red-900/10 flex items-center justify-between text-xs font-semibold text-slate-600">
                  <span>Fiat Justitia</span>
                  <span className="font-mono text-[#8B0000]">244 Hulftsdorp St.</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. OUR HISTORY (TIMELINE + ARCHIVAL PLAQUES) */}
      <section id="about-history" className="py-12 sm:py-16 lg:py-20 bg-[#FAFAFA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-8 sm:mb-12">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#C62828]">Institutional Journey</p>
            <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-900 mt-2">Our History</h2>
            <div className="w-16 h-1 rounded-full bg-lsu-gradient mt-4" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            {/* Chronological Timeline */}
            <div className="lg:col-span-7 relative space-y-6 sm:space-y-8 pl-7 sm:pl-10 before:content-[''] before:absolute before:left-[11px] sm:before:left-[15px] before:top-3 before:bottom-3 before:w-[2px] before:bg-gradient-to-b before:from-[#C62828] before:via-[#8B0000]/50 before:to-[#6E0000]/20">
              {HISTORY_MILESTONES.map((step) => (
                <div key={step.era} className="relative">
                  <span className="absolute -left-7 sm:-left-10 top-1.5 w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-lsu-gradient ring-4 ring-white shadow-md flex items-center justify-center">
                    <span className="w-2 h-2 rounded-full bg-white" />
                  </span>
                  <div className="glass-card rounded-2xl p-5 sm:p-7">
                    <div className="font-mono text-xs font-bold uppercase tracking-wider text-[#8B0000] mb-1.5 sm:mb-2">
                      {step.era}
                    </div>
                    <h3 className="font-serif text-lg sm:text-2xl font-bold text-slate-900 mb-2">{step.title}</h3>
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">{step.description}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Right: Heritage & Archival Plaques */}
            <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-24">
              <div className="rounded-2xl sm:rounded-3xl bg-white border border-slate-200/80 shadow-sm p-5 sm:p-7 flex flex-col justify-between space-y-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#8B0000]">
                    1894 Founding Charter
                  </span>
                  <Scale className="w-5 h-5 text-[#8B0000]" />
                </div>

                <figure className="space-y-2.5">
                  <ArchivalImage
                    src="/assets/aistudio/Sir_Ponnambalam_Ramanathan_a2766fcf.jpg"
                    alt="Sir Ponnambalam Ramanathan — Inaugural President of the Law Students' Union of Sri Lanka (1894)"
                    aspectClass="aspect-[4/3]"
                    fitClass="object-contain p-2"
                    bgClass="bg-white"
                    fallbackTitle="Sir Ponnambalam Ramanathan (1894)"
                  />
                  <figcaption className="text-xs font-serif italic text-slate-500">
                    Fig. 1 — Archival portrait of Sir Ponnambalam Ramanathan, Inaugural President (1894).
                  </figcaption>
                </figure>

                <div className="space-y-2">
                  <h4 className="font-serif text-xl font-bold text-slate-900">
                    Sir Ponnambalam Ramanathan
                  </h4>
                  <p className="text-xs font-semibold text-[#C62828]">Inaugural President · 1894</p>
                  <p className="text-sm text-slate-600 leading-relaxed pt-1">
                    Eminent statesman, Solicitor-General, and jurist who presided over the establishment of the Union in 1894, laying the institutional groundwork for student representation in Sri Lanka.
                  </p>
                </div>
                <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>Hulftsdorp Archives</span>
                  <span className="font-mono text-[#8B0000]">Vol. I · 1894</span>
                </div>
              </div>

              <div className="rounded-3xl bg-lsu-gradient text-white p-7 sm:p-8 shadow-lg space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#F4DF8F]">
                    Sri Lanka Law College
                  </span>
                  <Landmark className="w-5 h-5 text-[#F4DF8F]" />
                </div>
                <h4 className="font-serif text-xl font-bold">More Than a Century at Hulftsdorp</h4>
                <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                  From nineteenth-century debating societies to national moot courts, legal reviews, and student welfare advocacy, every batch has added a chapter to Hulftsdorp’s living history.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. OUR PURPOSE (CRIMSON BANNER + STATS STRIP) */}
      <section className="py-12 sm:py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="relative rounded-2xl sm:rounded-3xl bg-lsu-gradient text-white p-6 sm:p-10 lg:p-14 shadow-xl overflow-hidden">
            <div className="absolute -top-24 -right-24 w-80 h-80 rounded-full bg-white/10 blur-3xl pointer-events-none" />
            <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-black/20 blur-3xl pointer-events-none" />

            <div className="relative z-10 max-w-4xl mx-auto text-center space-y-4 sm:space-y-5">
              <p className="text-xs font-bold uppercase tracking-widest text-[#F4DF8F]">Institutional Mission</p>
              <h2 className="font-serif text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight">Our Purpose</h2>
              <p className="font-serif text-base sm:text-xl lg:text-2xl text-white/95 leading-relaxed font-medium">
                The Union exists to represent, support and empower the law student community. It seeks to create an environment in which students can develop not only as future legal practitioners but also as responsible citizens, critical thinkers and leaders.
              </p>
              <p className="text-sm sm:text-base text-white/80 leading-relaxed max-w-3xl mx-auto">
                Through student representation, academic initiatives, professional engagement and extracurricular activities, the LSU works to strengthen the student experience and contribute to the broader development of legal education in Sri Lanka.
              </p>
            </div>
          </div>

          {/* Stats Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 mt-4 sm:-mt-6 relative z-20 max-w-4xl mx-auto px-0 sm:px-4">
            <div className="bg-white rounded-2xl p-5 sm:p-6 text-center shadow-lg border border-slate-100">
              <div className="font-serif text-3xl sm:text-4xl font-extrabold text-[#8B0000] tabular-nums">1894</div>
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mt-1">Founded</div>
            </div>
            <div className="bg-white rounded-2xl p-5 sm:p-6 text-center shadow-lg border border-slate-100">
              <div className="font-serif text-3xl sm:text-4xl font-extrabold text-[#8B0000] tabular-nums">130+</div>
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mt-1">Years of Heritage</div>
            </div>
            <div className="bg-white rounded-2xl p-5 sm:p-6 text-center shadow-lg border border-slate-100">
              <div className="font-serif text-3xl sm:text-4xl font-extrabold text-[#8B0000] tabular-nums">5</div>
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mt-1">Core Commitments</div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. OUR CORE COMMITMENTS (5 PILLARS) */}
      <section id="about-commitments" className="py-12 sm:py-16 lg:py-20 bg-[#FAFAFA] border-y border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-12">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#C62828]">Five Pillars of Service</p>
            <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-900 mt-2">Our Core Commitments</h2>
            <div className="w-16 h-1 rounded-full bg-lsu-gradient mx-auto mt-4" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            {CORE_COMMITMENTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.id}
                  className={`bg-white rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md transition-all overflow-hidden flex flex-col ${
                    item.wide ? 'md:col-span-2 lg:col-span-2' : ''
                  }`}
                >
                  <div className="h-1.5 bg-lsu-gradient" />
                  <div
                    className={`p-5 sm:p-7 flex-1 flex ${
                      item.wide ? 'flex-col sm:flex-row sm:items-center gap-4 sm:gap-6' : 'flex-col'
                    }`}
                  >
                    <div
                      className={`rounded-xl bg-red-50 text-[#8B0000] flex items-center justify-center shrink-0 ${
                        item.wide ? 'w-12 h-12 sm:w-14 sm:h-14' : 'w-12 h-12 mb-4 sm:mb-5'
                      }`}
                    >
                      <Icon className={item.wide ? 'w-6 h-6 sm:w-7 sm:h-7' : 'w-6 h-6'} />
                    </div>
                    <div>
                      <h3 className="font-serif text-lg sm:text-xl font-bold text-slate-900 mb-2">{item.title}</h3>
                      <p className="text-sm text-slate-600 leading-relaxed">{item.description}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. OUR LEGACY */}
      <section className="py-12 sm:py-16 lg:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-5 space-y-4 sm:space-y-5">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#C62828]">Institutional Continuity</p>
              <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-900 leading-tight">Our Legacy</h2>
              <div className="w-16 h-1 rounded-full bg-lsu-gradient" />
              <div className="space-y-4 text-sm sm:text-base text-slate-600 leading-relaxed pt-1">
                <p>
                  The legacy of the Law Students’ Union is built upon generations of student participation, collective responsibility and institutional continuity. Every committee inherits an institution shaped by those who served before it and carries the responsibility of contributing to its future.
                </p>
                <p>
                  The Union recognises that its significance extends beyond the activities conducted during any particular term. It lies in the opportunities it creates, the voices it represents, the knowledge it preserves and the generations of students it brings together.
                </p>
                <p>
                  As the Union continues to evolve, it remains committed to preserving its traditions while embracing new ideas, strengthening student engagement and responding to the changing landscape of legal education.
                </p>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-6">
              {/* Two Historical LSU Archival Photographs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <figure className="space-y-3">
                  <ArchivalImage
                    src="/assets/aistudio/WhatsApp_Image_2026-12-18_at_10.09.55_987a5cc1.jpeg"
                    alt="Sri Lanka Law College Law Students' Union 1990 Executive Committee archival photograph"
                    aspectClass="aspect-[4/3]"
                    fitClass="object-contain"
                    bgClass="bg-[#F7F4EE]"
                    fallbackTitle="LSU Executive Committee · 1990"
                  />
                  <figcaption className="space-y-0.5">
                    <div className="text-xs font-mono font-semibold uppercase tracking-wider text-[#8B0000]">
                      Hulftsdorp Archive · 1990
                    </div>
                    <p className="font-serif text-base font-bold text-slate-900">
                      Law Students’ Union, 1990
                    </p>
                    <p className="text-xs font-serif italic text-slate-500">
                      Fig. 2 — Past committee members at Sri Lanka Law College beneath the Union banner.
                    </p>
                  </figcaption>
                </figure>

                <figure className="space-y-3">
                  <ArchivalImage
                    src="/assets/aistudio/WhatsApp_Image_2026-12-18_at_10.09.58_86c28907.jpeg"
                    alt="Historic Law Students' Union committee portrait outside Sri Lanka Law College arched entrance"
                    aspectClass="aspect-[4/3]"
                    fitClass="object-cover object-center"
                    bgClass="bg-[#F7F4EE]"
                    fallbackTitle="Past LSU Committee at Law College"
                  />
                  <figcaption className="space-y-0.5">
                    <div className="text-xs font-mono font-semibold uppercase tracking-wider text-[#8B0000]">
                      Hulftsdorp Archive · Past Committees
                    </div>
                    <p className="font-serif text-base font-bold text-slate-900">
                      Generations of Student Leadership
                    </p>
                    <p className="text-xs font-serif italic text-slate-500">
                      Fig. 3 — Past LSU officials gathered on the lawn outside the historic Hulftsdorp courtyard.
                    </p>
                  </figcaption>
                </figure>
              </div>

              {/* Lead Legacy Feature Card */}
              <div className="rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#FFF8F8] to-white border border-red-900/15 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5 sm:gap-6">
                <div className="space-y-2 max-w-lg">
                  <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#8B0000]">
                    Collective Stewardship · 1894–2026
                  </div>
                  <h4 className="font-serif text-lg sm:text-2xl font-bold text-slate-900">
                    Executive Leadership & Student Assemblies
                  </h4>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Successive elected committees safeguard student rights before the Council of Legal Education while uniting batches across the Sri Lanka Law College community.
                  </p>
                </div>
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-lsu-gradient text-white flex items-center justify-center shrink-0 shadow-md">
                  <Users className="w-6 h-6 sm:w-7 sm:h-7" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. EXECUTIVE COMMITTEE & TRANSPARENCY HUB (LIVE BACKEND DATA) */}
      <section className="py-12 sm:py-16 lg:py-20 bg-[#FAFAFA] border-t border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-14">
          {/* Transparency Hub */}
          <div className="rounded-2xl sm:rounded-3xl bg-lsu-gradient p-5 sm:p-8 lg:p-10 text-white grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-center">
            <div className="lg:col-span-5 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-widest text-[#F4DF8F]">
                Transparency Hub · Official Documents
              </div>
              <h3 className="font-serif text-xl sm:text-3xl font-bold">Constitution & Financial Reports</h3>
              <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                Download signed copies of the LSU Charter, annual financial summaries, and council records.
              </p>
            </div>
            <div className="lg:col-span-7 space-y-3">
              {transparencyDocs.map((doc) => (
                <a
                  key={doc.id}
                  href={doc.signedDownloadUrl}
                  download
                  className="flex items-center justify-between gap-4 min-h-[52px] p-3.5 sm:p-4 rounded-2xl bg-white/15 hover:bg-white/25 transition"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white line-clamp-2 sm:truncate">{doc.title}</div>
                    <div className="text-[11px] text-white/75 mt-0.5">
                      {doc.docType.replace(/_/g, ' ')} · FY {doc.fiscalYear}
                    </div>
                  </div>
                  <Download className="w-5 h-5 shrink-0 text-[#F4DF8F]" />
                </a>
              ))}
            </div>
          </div>

          {/* Executive Committee */}
          <div>
            <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-10">
              <h3 className="font-serif text-2xl sm:text-3xl font-bold text-slate-900">Executive Committee For Year 2027</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {committee.map((m) => (
                <div key={m.id} className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200/80 flex items-center gap-4 shadow-sm hover:shadow-md transition-shadow">
                  <CommitteeAvatar avatarUrl={m.avatarUrl} name={m.name} initials={m.initials} />
                  <div className="min-w-0 flex-1">
                    <h4 className="font-bold text-slate-900 truncate">{m.name}</h4>
                    <p className="text-xs font-semibold text-[#C62828] mt-0.5">{m.role}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 7. LOOKING AHEAD (FUTURE DIRECTION + CLOSING QUOTE) */}
      <section className="py-12 sm:py-16 lg:py-20 bg-gradient-to-b from-white via-[#fff5f5] to-[#fef2f2] border-t border-red-100/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-12">
          <div className="max-w-3xl mx-auto text-center space-y-4 sm:space-y-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#C62828]">The Next Century</p>
            <h2 className="font-serif text-2xl sm:text-4xl lg:text-5xl font-bold text-slate-900">Looking Ahead</h2>
            <p className="text-sm sm:text-lg text-slate-600 leading-relaxed">
              More than a century after its establishment, the Law Students’ Union of Sri Lanka continues its journey with a forward-looking vision: to build a more connected, informed, inclusive and empowered law student community.
            </p>
            <p className="text-sm sm:text-lg text-slate-600 leading-relaxed">
              By strengthening academic initiatives, expanding professional opportunities, embracing digital transformation and encouraging national-level collaboration, the Union seeks to create lasting value for present and future generations of law students.
            </p>
          </div>

          {/* Digital Transformation Action Band */}
          <div className="rounded-2xl sm:rounded-3xl bg-white border border-red-900/15 shadow-sm p-6 sm:p-8 lg:p-10 flex flex-col lg:flex-row items-center justify-between gap-6 sm:gap-8">
            <div className="space-y-2 max-w-2xl text-center lg:text-left">
              <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#8B0000]">
                Digital Transformation · Academic & Member Hub
              </div>
              <h3 className="font-serif text-xl sm:text-2xl font-bold text-slate-900">
                Modern Academic Library, National Events & Member Welfare
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Explore peer-reviewed publications, reserve seats at upcoming national moots and seminars, or access student welfare support directly through the Union platform.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-3 w-full sm:w-auto shrink-0">
              <button
                onClick={() => onNavigate('publications')}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-3 rounded-full bg-lsu-gradient text-white text-xs font-semibold shadow-sm whitespace-nowrap transition"
              >
                <span>Browse Publications</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => onNavigate('events')}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-3 rounded-full bg-white text-[#8B0000] border border-[#8B0000]/25 hover:border-[#8B0000] hover:bg-red-50/40 text-xs font-semibold whitespace-nowrap transition"
              >
                <span>View Events</span>
              </button>
            </div>
          </div>

          {/* Bold Closing Quote Card */}
          <div className="max-w-4xl mx-auto">
            <div className="rounded-2xl sm:rounded-3xl bg-lsu-gradient p-6 sm:p-10 lg:p-12 text-center text-white shadow-xl relative overflow-hidden">
              <div className="absolute top-3 left-6 font-serif text-6xl sm:text-7xl text-white/15 leading-none select-none">“</div>
              <blockquote className="relative z-10 font-serif text-lg sm:text-2xl lg:text-3xl font-bold leading-snug tracking-tight">
                Our history gives us our foundation. Our students give us our purpose. Our future is a responsibility we build together.
              </blockquote>
              <div className="mt-5 sm:mt-6 text-xs font-bold uppercase tracking-widest text-[#F4DF8F]">
                Law Students’ Union of Sri Lanka · Est. 1894
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
