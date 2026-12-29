import { FaCheck, FaExternalLinkAlt, FaTrash } from 'react-icons/fa';
import { getDomainLabel } from '@/shared/lib/urlMappings';
import type { UrlMapping } from '@/features/urls/types/url';
import { UrlLinkIcon } from '@/features/urls/ui/UrlSurfacePrimitives';
import { UrlValueField } from '@/features/urls/ui/UrlValueField';
import { Tooltip } from '@/shared/ui';

interface UrlMappingCardProps {
  copiedUrl: string | null;
  formatDate: (date: string) => string;
  isDeleting: boolean;
  isSelectMode?: boolean;
  isSelected?: boolean;
  mapping: UrlMapping;
  onCopy: (url: string) => void;
  onDelete: () => void;
  onDetails: () => void;
  onToggleSelect?: () => void;
}

export const UrlMappingCard = ({
  copiedUrl,
  formatDate,
  isDeleting,
  isSelectMode = false,
  isSelected = false,
  mapping,
  onCopy,
  onDelete,
  onDetails,
  onToggleSelect,
}: UrlMappingCardProps) => {
  const domain = getDomainLabel(mapping.originalUrl);
  const shortDisplay = mapping.shortUrl.replace(/^https?:\/\//, '');
  const clickCountLabel = `${mapping.clickCount} ${mapping.clickCount === 1 ? 'click' : 'clicks'}`;
  const handleCardClick = isSelectMode ? onToggleSelect : onDetails;

  return (
    <div
      className={`group overflow-hidden rounded-2xl border transition-all duration-200 ${
        isSelectMode && isSelected
          ? 'border-blue-500/50 bg-blue-900/10 ring-1 ring-blue-500/30'
          : 'border-[color:var(--card-border)] bg-[var(--card-bg)] hover:border-blue-500/25 hover:bg-[var(--surface-hover)]'
      }`}
    >
      {/* ── Header ─────────────────────────────────────────── */}
      <div className="flex items-center gap-3 border-b border-[color:var(--border)] px-5 py-3.5">
        <button
          type="button"
          disabled={mapping.disabled}
          aria-label={
            mapping.disabled
              ? `Disabled link for ${domain}`
              : isSelectMode
                ? `Toggle selection for ${domain}`
                : `Open details for ${domain}`
          }
          aria-pressed={isSelectMode ? isSelected : undefined}
          onClick={handleCardClick}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
        >
          {isSelectMode && !mapping.disabled ? (
            <span
              className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md border-2 transition-all duration-150 ${
                isSelected
                  ? 'border-blue-500 bg-blue-500'
                  : 'border-[color:var(--text-muted)] bg-transparent'
              }`}
            >
              {isSelected && <FaCheck className="h-2.5 w-2.5 text-[color:var(--text-on-accent)]" />}
            </span>
          ) : (
            <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl border border-[color:var(--avatar-border)] bg-[var(--avatar-bg)]">
              <UrlLinkIcon />
            </span>
          )}

          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-medium text-[color:var(--text-secondary)]">
              {domain}
            </span>
            <span className="mt-0.5 block text-xs text-[color:var(--text-muted)]">
              {formatDate(mapping.createdAt)}
            </span>
          </span>
        </button>

        <div className="flex items-center gap-2">
          <div className="flex flex-col items-end gap-1.5">
            <span className="rounded-full border border-[color:var(--border)] bg-[var(--card-bg)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[color:var(--text-muted)]">
              {clickCountLabel}
            </span>
            {mapping.disabled && (
              <span className="text-xs text-[color:var(--danger-text)]">Disabled</span>
            )}
          </div>

          {!isSelectMode && !mapping.disabled && (
            <>
              <Tooltip content="Open short URL">
                <a
                  href={mapping.shortUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg p-2 text-[color:var(--text-muted)] transition-all hover:bg-[var(--badge-bg)] hover:text-[color:var(--avatar-text)]"
                  aria-label={`Open short URL ${mapping.shortUrl}`}
                >
                  <FaExternalLinkAlt className="h-3 w-3" />
                </a>
              </Tooltip>
              <Tooltip content="Delete URL">
                <button
                  type="button"
                  onClick={onDelete}
                  disabled={isDeleting}
                  className="rounded-lg p-2 text-[color:var(--danger-text)] transition-all hover:bg-[var(--danger-bg)] hover:text-[color:var(--danger-text)] disabled:opacity-40"
                  aria-label="Delete URL"
                  title="Delete URL"
                >
                  <FaTrash className="h-3 w-3" />
                </button>
              </Tooltip>
            </>
          )}
        </div>
      </div>

      {/* ── Body ───────────────────────────────────────────── */}
      <div className="space-y-3 px-5 py-4">
        <UrlValueField
          copyValue={mapping.shortUrl}
          copiedValue={copiedUrl}
          displayValue={shortDisplay}
          href={mapping.disabled ? undefined : mapping.shortUrl}
          label="Short URL"
          onCopy={mapping.disabled ? undefined : onCopy}
          tone="primary"
          value={mapping.shortUrl}
          valueClassName="text-sm"
          valueLabel={mapping.shortUrl}
        />

        <UrlValueField
          copiedValue={copiedUrl}
          label="Original URL"
          onCopy={onCopy}
          value={mapping.originalUrl}
          valueClassName="text-xs"
          valueLabel={mapping.originalUrl}
        />

        {mapping.expirationDate && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-500/15 bg-amber-900/15 px-3 py-2">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-amber-400/60">
              Expires
            </span>
            <span
              className="ml-auto text-xs text-amber-300/70"
              style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem' }}
            >
              {formatDate(mapping.expirationDate)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
