import { Label, Radio, RadioGroup, TextArea, TextField } from 'react-aria-components';
import type { VersionInput } from '../api/versions';
import { useT } from '../i18n';
import { nextVersionLabels } from './versionRules';

/** Major or minor (minor first and the default) with the label each would get, and the version comment. */
export function VersionFields({ current, value, onChange }: {
  /** The document's version label now. */
  current: string | null;
  value: VersionInput;
  onChange: (value: VersionInput) => void;
}) {
  const t = useT();
  const next = nextVersionLabels(current);
  const option = (text: string, label: string) => (label ? `${text} (${label})` : text);
  return (
    <>
      <RadioGroup
        className="field radio-group"
        value={value.major ? 'major' : 'minor'}
        onChange={(v) => onChange({ ...value, major: v === 'major' })}
      >
        <Label>{t('versionType')}</Label>
        <Radio value="minor" className="radio">{option(t('versionTypeMinor'), next.minor)}</Radio>
        <Radio value="major" className="radio">{option(t('versionTypeMajor'), next.major)}</Radio>
      </RadioGroup>
      <TextField name="comment" className="field" value={value.comment} onChange={(comment) => onChange({ ...value, comment })}>
        <Label>{t('versionComment')}</Label>
        <TextArea rows={3} />
      </TextField>
    </>
  );
}
