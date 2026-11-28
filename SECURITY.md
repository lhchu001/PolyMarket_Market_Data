# Security Policy

## Project status

This is a read-only market-data application, not a trading or
custody system.

No formal security audit or long-term support commitment is asserted.

## Reporting a vulnerability

Do not disclose exploitable security details in a public issue.

If GitHub private vulnerability reporting is enabled, use the
repository's Security tab to submit a private report.

If private reporting is unavailable, open a minimal issue requesting
a private contact channel without publishing exploit details,
credentials, or sensitive logs.

Maintainers should enable private vulnerability reporting before
a public release.

## Include in a private report

- Affected revision or release.
- Operating system and dependency versions.
- Reproduction steps.
- Expected and observed behavior.
- Potential impact.
- A minimal proof of concept, if safe.

No response-time guarantee is currently offered.

## Sensitive information

Never commit or share:

- Private keys or seed phrases.
- Wallet credentials.
- API secrets.
- GitHub tokens.
- Production environment files.
- Unredacted personal information.

If a credential is exposed, revoke or rotate it immediately.
Removing it from the latest commit is not sufficient.

## Deployment risks

The current application does not include:

- User authentication.
- Application-level request rate limiting.
- Comprehensive abuse protection.
- A persistent audit trail.

CORS is not authentication.

Before exposing the backend publicly, add suitable access controls,
rate limits, timeouts, monitoring, and resource limits.

The order-book and history routes can generate upstream requests.
Limit expensive or abusive request patterns.

## Dependencies

Review dependency updates and upstream API changes regularly.

A successful build or passing unit tests is not a security audit.

## External services

Respect Polymarket's terms, API limits, geographic restrictions,
and applicable law. Do not implement controls intended to bypass
service restrictions.