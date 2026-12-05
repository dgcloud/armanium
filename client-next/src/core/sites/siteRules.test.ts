import { describe, expect, it } from 'vitest';
import { createSiteError, memberError, memberOutcome, shortNameProblem, suggestShortName } from './siteRules';

const fail = (status: number, briefSummary = '') => ({ status, message: JSON.stringify({ error: { statusCode: status, briefSummary } }) });

describe('suggestShortName', () => {
  it('lower-cases, turns å and ä into a, ö into o and any other run of characters into one dash', () => {
    expect(suggestShortName('Projekt Åre & Älvdalen')).toBe('projekt-are-alvdalen');
    expect(suggestShortName('Östra Öland')).toBe('ostra-oland');
    expect(suggestShortName('Q1/2024 – Plan (v2)')).toBe('q1-2024-plan-v2');
  });
  it('trims dashes at both ends and gives nothing for a title without letters or digits', () => {
    expect(suggestShortName('  --Hello--  ')).toBe('hello');
    expect(suggestShortName('!!!')).toBe('');
    expect(suggestShortName('')).toBe('');
  });
  it('keeps at most 72 characters and no dash at the end of the cut', () => {
    const long = suggestShortName(`${'a'.repeat(71)} b`);
    expect(long).toBe('a'.repeat(71));
    expect(suggestShortName('a'.repeat(100))).toHaveLength(72);
  });
});

describe('shortNameProblem', () => {
  it('accepts letters, capitals included, digits and dashes up to 72', () => {
    for (const ok of ['a', 'my-site-2', 'My-Site', '-x-', 'a'.repeat(72)]) expect(shortNameProblem(ok)).toBeNull();
  });
  it('names what is wrong', () => {
    expect(shortNameProblem('')).toBe('required');
    for (const bad of ['my site', 'Sitå', 'sitå', 'a_b', 'a.b']) expect(shortNameProblem(bad)).toBe('characters');
    expect(shortNameProblem('a'.repeat(73))).toBe('long');
  });
});

describe('createSiteError', () => {
  it('maps the answers of POST /sites', () => {
    expect(createSiteError(fail(409, 'Unable to create site because the site short name x is already in use.'))).toBe('taken');
    expect(createSiteError(fail(400, 'Invalid site id - should consist of alphanumeric/dash characters'))).toBe('refusedName');
    expect(createSiteError(fail(400, 'Site id exceeds max length of 72 characters'))).toBe('refusedName');
    expect(createSiteError(fail(403, 'Permission was denied'))).toBe('failed');
  });
  it('says the name was refused only when the answer is about the id', () => {
    expect(createSiteError(fail(400, 'Site title is expected: null'))).toBe('failed');
    expect(createSiteError(fail(400))).toBe('failed');
  });
  it('treats no answer and a server error as possibly done', () => {
    expect(createSiteError({ error: new Error('Network request failed') })).toBe('lost');
    expect(createSiteError(fail(502))).toBe('lost');
    expect(createSiteError(null)).toBe('lost');
  });
});

describe('memberError', () => {
  it('tells the last manager rule from a missing right on 422', () => {
    const only = 'A site requires at least one site manager.  You cannot change the role of ann, because they are currently the only site manager.';
    expect(memberError(fail(422, only), 'change')).toBe('lastManager');
    expect(memberError(fail(422, 'The current user does not have permissions to modify the membership details of the site x.'), 'change')).toBe('forbidden');
  });
  it('knows the last manager from a removal and the one who is no member on 400', () => {
    expect(memberError(fail(400, "Can't remove last manager of site x"), 'remove')).toBe('lastManager');
    expect(memberError(fail(400, 'User is not a member of the site'), 'change')).toBe('gone');
    expect(memberError(fail(400, 'Given authority is not a member of the site'), 'remove')).toBe('gone');
    expect(memberError(fail(400, "Unknown role 'x'"), 'add')).toBe('failed');
    // The last-manager text is only meant for a removal.
    expect(memberError(fail(400, "Can't remove last manager of site x"), 'change')).toBe('failed');
  });
  it('leaves a 422 and a removal\'s 400 that no text explains unclear, whatever the language of the repository', () => {
    expect(memberError(fail(422, 'Ändringen nekades'), 'change')).toBe('unclear');
    expect(memberError(fail(422), 'change')).toBe('unclear');
    expect(memberError(fail(400, 'Kan inte ta bort sista ansvarig'), 'remove')).toBe('unclear');
    // Only a removal's 400 is unclear: a change or an addition with such an answer is a plain failure.
    expect(memberError(fail(400, 'Okänd roll'), 'change')).toBe('failed');
    expect(memberError(fail(400, 'Okänd roll'), 'add')).toBe('failed');
  });
  it('maps the other statuses', () => {
    expect(memberError(fail(409, 'ann is already a member of site x'), 'add')).toBe('duplicate');
    expect(memberError(fail(403, 'Permission was denied'), 'add')).toBe('forbidden');
    expect(memberError(fail(404, 'The entity with id: zed was not found'), 'add')).toBe('notFound');
    expect(memberError(fail(500), 'remove')).toBe('network');
    expect(memberError({ error: new Error('Network request failed') }, 'change')).toBe('network');
    expect(memberError(fail(418), 'change')).toBe('failed');
  });
});

describe('memberOutcome', () => {
  it('is the refusal itself when it cannot mean lost rights', () => {
    for (const kind of ['duplicate', 'lastManager', 'gone', 'network', 'failed'] as const) {
      for (const role of ['SiteManager', 'SiteConsumer', null, undefined]) expect(memberOutcome(kind, role)).toBe(kind);
    }
  });
  it('is lost rights when the user is no manager any more, or the site is gone or hidden', () => {
    for (const kind of ['forbidden', 'notFound', 'unclear'] as const) {
      expect(memberOutcome(kind, 'SiteCollaborator')).toBe('lostRights');
      expect(memberOutcome(kind, '')).toBe('lostRights');
      expect(memberOutcome(kind, null)).toBe('lostRights');
    }
  });
  it('keeps the refusal for a user who still is a manager; an unclear one stays unclear', () => {
    expect(memberOutcome('forbidden', 'SiteManager')).toBe('forbidden');
    expect(memberOutcome('notFound', 'SiteManager')).toBe('notFound');
    expect(memberOutcome('unclear', 'SiteManager')).toBe('unclear');
  });
  it('does not guess when the site could not be read', () => {
    expect(memberOutcome('forbidden', undefined)).toBe('forbidden');
    expect(memberOutcome('notFound', undefined)).toBe('notFound');
    expect(memberOutcome('unclear', undefined)).toBe('failed');
  });
});
