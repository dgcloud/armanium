import { Label, Radio, RadioGroup, Text } from 'react-aria-components';
import type { Visibility } from '../api/sites';
import { useT } from '../i18n';

/**
 * Public or Private. `value` null: neither is chosen, as for a moderated site (`moderated` says so; moderated
 * sites are neither made nor chosen here, so leaving both unchosen keeps it).
 */
export function VisibilityField({ value, onChange, moderated = false }: {
  value: Visibility | null;
  onChange: (value: Visibility) => void;
  moderated?: boolean;
}) {
  const t = useT();
  const option = (v: Visibility, label: 'sitePublic' | 'sitePrivate', help: 'sitePublicHelp' | 'sitePrivateHelp') => (
    <Radio value={v} className="radio radio-help">
      <span>
        <span className="radio-label">{t(label)}</span>
        <span className="muted">{t(help)}</span>
      </span>
    </Radio>
  );
  return (
    <RadioGroup className="field radio-group" value={value} onChange={(v) => onChange(v as Visibility)}>
      <Label>{t('siteVisibility')}</Label>
      {moderated && <Text slot="description" className="field-warning">{t('siteModeratedNote')}</Text>}
      {option('PUBLIC', 'sitePublic', 'sitePublicHelp')}
      {option('PRIVATE', 'sitePrivate', 'sitePrivateHelp')}
    </RadioGroup>
  );
}
