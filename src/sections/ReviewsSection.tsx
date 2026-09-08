import type { CmsData } from '@/types/cms'
import type { SectionVariant } from '@/components/ui/Section'
import { pickImgSrc, buildSrcSet } from '@/lib/imageVariants'
import { Section } from '@/components/ui/Section'
import { Card } from '@/components/ui/Card'
import { SectionHeading } from '@/components/scrollytelling/SectionHeading'
import { MessageSquareIcon } from 'lucide-animated'

export function ReviewsSection({ cms, variant }: { cms: CmsData; variant?: SectionVariant }) {
  if (cms.testimonials.length === 0) return null
  const sorted = [...cms.testimonials].sort((a, b) => a.sortOrder - b.sortOrder)
  return (
    <Section id="reviews" variant={variant}>
      <SectionHeading id="reviews" icon={MessageSquareIcon}>{cms.texts.headings.reviews}</SectionHeading>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {sorted.map((t) => (
          <div key={t.id} data-stagger-card className="h-full">
            <Card className="flex flex-col gap-4 bg-white/15 border-white/30 shadow-lg shadow-black/20 transition-all duration-300 hover:bg-white/20 hover:border-white/40 hover:shadow-[0_8px_32px_rgba(168,85,247,0.1)]">
              {t.photoUrl && (
                <img
                  src={pickImgSrc(t.photoUrl, t.photoThumbUrl)}
                  srcSet={buildSrcSet(t.photoUrl, t.photoThumbUrl)}
                  sizes="(max-width: 640px) 20vw, 3rem"
                  alt={t.name}
                  className="h-12 w-12 rounded-full object-cover"
                  loading="lazy"
                  decoding="async"
                />
              )}
              <blockquote className="flex-1 text-sm leading-relaxed text-min-text/90 italic">
                &ldquo;{t.text}&rdquo;
              </blockquote>
              <p className="text-sm font-semibold text-min-text">— {t.name}</p>
            </Card>
          </div>
        ))}
      </div>
    </Section>
  )
}