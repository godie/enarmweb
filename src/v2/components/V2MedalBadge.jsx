export const V2_MEDAL_TIERS = Object.freeze(['gold', 'silver', 'bronze']);

const TIER_BY_RANK = Object.freeze({
  1: 'gold',
  2: 'silver',
  3: 'bronze',
});

const DEFAULT_LABEL_BY_TIER = Object.freeze({
  gold: 'Medalla de oro',
  silver: 'Medalla de plata',
  bronze: 'Medalla de bronce',
});

const V2MedalBadge = ({
  rank,
  tier,
  showRank = rank != null,
  size = 'md',
  label,
  className = '',
  decorative = false,
  ...rest
}) => {
  const resolvedTier = V2_MEDAL_TIERS.includes(tier)
    ? tier
    : TIER_BY_RANK[rank] || 'gold';
  const resolvedSize = size === 'sm' ? 'sm' : 'md';
  const defaultLabel =
    rank != null
      ? `Posición ${rank} — ${DEFAULT_LABEL_BY_TIER[resolvedTier]}`
      : DEFAULT_LABEL_BY_TIER[resolvedTier];
  const accessibleLabel = label || defaultLabel;

  return (
    <span
      className={`v2-medal-badge v2-medal-badge--${resolvedTier} v2-medal-badge--${resolvedSize} ${className}`.trim()}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : accessibleLabel}
      aria-hidden={decorative ? 'true' : undefined}
      data-medal-tier={resolvedTier}
      {...rest}
    >
      <i
        className='material-icons v2-medal-badge-icon'
        aria-hidden='true'
      >
        emoji_events
      </i>
      {showRank && rank != null && (
        <span className='v2-medal-badge-rank' aria-hidden='true'>
          {rank}
        </span>
      )}
    </span>
  );
};

export default V2MedalBadge;
