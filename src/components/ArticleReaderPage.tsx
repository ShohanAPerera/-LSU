import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Calendar, Check, Clock, Link2, Newspaper, User } from 'lucide-react';
import type { ArticleDto } from '../lib/apiClient.ts';
import { LinkedText } from './LinkedText.tsx';

interface ArticleReaderPageProps {
  article: ArticleDto;
  relatedArticles: ArticleDto[];
  onBack: () => void;
  onSelectArticle: (article: ArticleDto) => void;
  onToast: (message: string, type?: 'success' | 'info' | 'error') => void;
}

function estimateReadTime(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / 200));
  return `${minutes} min read`;
}

export function ArticleReaderPage({
  article,
  relatedArticles,
  onBack,
  onSelectArticle,
  onToast,
}: ArticleReaderPageProps) {
  const [copied, setCopied] = useState(false);

  const paragraphs = useMemo(() => {
    return article.content
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
  }, [article.content]);

  const readTime = useMemo(() => estimateReadTime(article.content), [article.content]);

  const formattedDate = useMemo(() => {
    if (!article.publishedAt) return 'Union Dispatch';
    return new Date(article.publishedAt).toLocaleDateString('en-LK', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }, [article.publishedAt]);

  async function handleCopyLink() {
    const shareUrl = `${window.location.origin}/news/${encodeURIComponent(article.slug)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onToast('Article link copied to clipboard', 'success');
      setTimeout(() => setCopied(false), 2400);
    } catch {
      onToast('Could not copy link automatically', 'error');
    }
  }

  return (
    <article className="bg-white min-h-[70vh]">
      {/* Clean Top Reading Bar */}
      <div className="border-b border-slate-100 bg-[#FAFAFA]/80">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 sm:py-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 min-h-[40px] px-3 -ml-3 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 hover:text-[#8B0000] hover:bg-red-50/60 transition"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Back to News</span>
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-slate-200 bg-white hover:border-[#8B0000]/40 hover:text-[#8B0000] text-xs font-semibold text-slate-700 transition shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Link2 className="w-3.5 h-3.5" />}
            <span>{copied ? 'Link Copied' : 'Share Link'}</span>
          </button>
        </div>
      </div>

      {/* Article Header */}
      <header className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 lg:pt-14 pb-6 sm:pb-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#C62828] mb-3 sm:mb-4">
          Law Students&apos; Union of Sri Lanka · Newsroom
        </p>

        <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 leading-[1.14] tracking-tight text-balance">
          {article.title}
        </h1>

        <div className="mt-6 pt-5 border-t border-slate-200/80 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs sm:text-sm text-slate-600">
          <div className="inline-flex items-center gap-2 font-medium text-slate-800">
            <span className="w-7 h-7 rounded-full bg-red-50 text-[#8B0000] flex items-center justify-center shrink-0">
              <User className="w-3.5 h-3.5" />
            </span>
            <span>{article.authorName || 'LSU Editorial Board'}</span>
          </div>
          <div className="inline-flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-[#8B0000] shrink-0" />
            <span>{formattedDate}</span>
          </div>
          <div className="inline-flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-[#8B0000] shrink-0" />
            <span>{readTime}</span>
          </div>
        </div>
      </header>

      {/* Hero Photograph */}
      {article.imageUrl && (
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-8 sm:pb-12">
          <div className="rounded-2xl sm:rounded-3xl overflow-hidden border border-slate-200/80 bg-slate-50 shadow-sm">
            <img
              src={article.imageUrl}
              alt={article.title}
              className="w-full max-h-[540px] object-cover mx-auto"
            />
          </div>
        </div>
      )}

      {/* Comfortable Reading Body */}
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pb-12 sm:pb-16">
        <div className="space-y-6 text-base sm:text-[18px] text-slate-800 leading-[1.85] font-normal">
          {paragraphs.map((paragraph, idx) => (
            <p key={idx} className="whitespace-pre-line">
              <LinkedText text={paragraph} />
            </p>
          ))}
        </div>

        {/* Editorial Sign-off Footer */}
        <div className="mt-12 pt-8 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="font-serif font-bold text-slate-900 text-base">
              Law Students&apos; Union of Sri Lanka
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Sri Lanka Law College, 244 Hulftsdorp Street, Colombo 12 ·{' '}
              <a href="mailto:lsu@sllc.ac.lk" className="text-[#8B0000] hover:underline font-medium">
                lsu@sllc.ac.lk
              </a>
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="self-start sm:self-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-full bg-lsu-gradient text-white text-xs font-semibold shadow-sm hover:opacity-95 transition whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All News &amp; Articles</span>
          </button>
        </div>
      </div>

      {/* More From Newsroom */}
      {relatedArticles.length > 0 && (
        <section className="bg-[#FAFAFA] border-t border-slate-200/80 py-10 sm:py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-end justify-between gap-4 mb-6 sm:mb-8">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#C62828]">Continue Reading</p>
                <h2 className="font-serif text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                  More from the Newsroom
                </h2>
              </div>
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#8B0000] hover:underline shrink-0"
              >
                View all <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
              {relatedArticles.slice(0, 3).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectArticle(item)}
                  className="text-left group bg-white rounded-2xl border border-slate-200/80 overflow-hidden hover:border-[#C62828]/40 transition flex flex-col"
                >
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      className="h-40 w-full object-cover border-b border-slate-100"
                    />
                  ) : (
                    <div className="h-40 bg-gradient-to-br from-red-50 to-slate-50 border-b border-slate-100 flex items-center justify-center text-[#8B0000]/35">
                      <Newspaper className="w-9 h-9" />
                    </div>
                  )}
                  <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-2.5">
                    <div>
                      <div className="text-[11px] font-semibold text-[#8B0000]">
                        {item.publishedAt
                          ? new Date(item.publishedAt).toLocaleDateString('en-LK', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            })
                          : 'Union Dispatch'}
                      </div>
                      <h3 className="font-serif text-base font-bold text-slate-900 group-hover:text-[#8B0000] leading-snug mt-1 transition">
                        {item.title}
                      </h3>
                    </div>
                    <span className="text-xs font-semibold text-[#8B0000] inline-flex items-center gap-1">
                      Read article <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}
    </article>
  );
}
