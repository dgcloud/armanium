# Security policy

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Report it privately through GitHub:
[Report a vulnerability](https://github.com/loftuxab/armanium/security/advisories/new)
(the repository's Security tab, "Report a vulnerability").

Include what you can of:

- the version or commit you tested, and how Armanium is deployed (container, base path, login type);
- the steps to reproduce, and what an attacker gains;
- the browser, and the Alfresco version if it matters.

Never include real credentials, tickets, tokens or customer documents in a report.

We aim to answer within five working days, and to tell you when a fix is planned. Please give us
a reasonable time to release a fix before you publish details. We are glad to credit you in the
advisory if you want.

## Supported versions

Security fixes are made on the `main` branch and included in the next release. Older releases
are not patched separately.

## Scope

In scope: the Armanium client in `client-next/` and its nginx container image, for example
cross-site scripting, leaking the session ticket or tokens, a flaw in the OpenID Connect login,
or a proxy configuration that exposes more of the repository than intended.

Out of scope:

- The Alfresco repository, Share, Solr and the OnlyOffice plugin and document server. Report
  those to their vendors. Armanium only offers what the repository's permissions allow, and the
  repository enforces them.
- The development stack in `docker/` and its default passwords. It is for local use only.
- Vulnerabilities in a third-party dependency that cannot be reached through Armanium. A
  dependency update is still welcome as an ordinary issue or pull request.
