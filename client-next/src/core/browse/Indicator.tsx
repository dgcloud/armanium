import type { ReactNode } from 'react';
import type { AppNode } from '../api/nodes';
import { getConfig, type IndicatorIcon, type IndicatorValue, type ListingView } from '../config/config';
import { useLanguage, useT } from '../i18n';
import { CheckIcon, ClockIcon, CrossIcon, DotIcon, FlagIcon, InfoIcon, LockIcon, StarIcon, WarningIcon } from './icons';
import { indicatorsFor, localText, propertyLines } from './listings';

const ICONS: Record<IndicatorIcon, () => ReactNode> = {
  check: CheckIcon, cross: CrossIcon, clock: ClockIcon, warning: WarningIcon, info: InfoIcon,
  star: () => <StarIcon filled />, flag: FlagIcon, lock: LockIcon, dot: DotIcon,
};

/** An icon in the tone's colour with the label as its text, or the label as a chip; the shape or the text carries the meaning. */
export function Indicator({ value }: { value: IndicatorValue }) {
  const { language } = useLanguage();
  const label = localText(value.label, language);
  // The title shows the whole label when the chip is cut to fit.
  if (!value.icon) return <span className={`indicator-chip tone-${value.tone}`} title={label}>{label}</span>;
  return (
    <span className={`indicator tone-${value.tone}`} title={label}>
      {ICONS[value.icon]()}
      <span className="visually-hidden">{label}</span>
    </span>
  );
}

/** The configured status indicators of a node in a view, side by side; nothing when it has none. */
export function NodeIndicators({ node, view }: { node: AppNode; view: ListingView }) {
  const found = indicatorsFor(getConfig().listings.indicators, view, node);
  if (found.length === 0) return null;
  return <span className="indicators">{found.map((f) => <Indicator key={f.property} value={f.value} />)}</span>;
}

/** The configured property columns of a view as "Label: value" lines, for the cards and the compact list. */
export function PropertyLines({ node, view }: { node: AppNode; view: ListingView }) {
  const t = useT();
  const { language } = useLanguage();
  return propertyLines(getConfig().listings.columns, view, node, language, { yes: t('formYes'), no: t('formNo') })
    .map((l) => <span key={l.property} className="doc-sub">{l.label}: {l.value}</span>);
}
