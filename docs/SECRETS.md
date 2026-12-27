# DENSO-LMS — Secrets & Credentials Management

Policy and setup guide covering required secrets, storage locations, strong generation commands, and rotation rules.

> [!IMPORTANT]
> Never commit `.env` files (already ignored via `.gitignore`). Share only `.env.example` templates.

## 1. Secret Locations

| File | Consumed By | Contains |
|---|---|---|
| `.env` (repo root) | `docker-compose.yml` | `MSSQL_SA_PASSWORD`, `STUDENT_DB_PASSWORD`, `STUDENT_DB_NAME` |
| `Backend-LMS-Admin-Teacher/.env` | Backend API (Express) | JWT secrets, app DB credentials, SMTP password, sync DB credentials |
| `NATIVE-LMS-Student/.env` | Student Portal (PHP) | Shared `SSO_JWT_SECRET`, Student MySQL password, session settings |

## 2. Required Secrets

### Backend (`Backend-LMS-Admin-Teacher/.env`)
| Variable | Required | Purpose |
|---|---|---|
| `JWT_SECRET` | Yes | `HS256` JWT signing key. **Must be >= 32 random characters.** |
| `SSO_JWT_SECRET`* | Yes | Cross-portal SSO signing key (when distinct from `JWT_SECRET`). |
| `DB_PASSWORD` | Yes | SQL Server application login password (`dls_lms_app`). |
| `MIGRATION_DB_PASSWORD` | Yes | SQL Server migration login password. |
| `STUDENT_DB_PASSWORD` | Sync enabled | Student MySQL database password. |
| `SMTP_PASSWORD` | Email enabled | SMTP account password for notifications and OTP emails. |

\* `NATIVE-LMS-Student/.env` must hold the **exact same** `SSO_JWT_SECRET` so SSO tokens verify across portals.

### Student Portal (`NATIVE-LMS-Student/.env`)
| Variable | Required | Purpose |
|---|---|---|
| `SSO_JWT_SECRET` | Yes | Identical to Backend SSO signing secret. |
| `DB_PASSWORD` | Yes | Student MySQL application login password. |

### Docker Compose Root (`.env`)
| Variable | Weak Local Default | Recommendation |
|---|---|---|
| `MSSQL_SA_PASSWORD` | `DimasErlan123` | Replace with a strong `>= 16`-char random password. |
| `STUDENT_DB_PASSWORD` | `root123` | Replace with a strong `>= 16`-char random password. |

## 3. Generating Strong Secrets

```bash
# Random 32+ byte base64 JWT secret
openssl rand -base64 32

# Alternative 64-char hex secret
openssl rand -hex 32

# Strong database password
openssl rand -base64 18
```

> [!TIP]
> Use separate `JWT_SECRET` and `SSO_JWT_SECRET` values per environment (development, staging, production) and never deploy sample or guessable strings.

## 4. Rotation Policy

1. Rotate `JWT_SECRET` at least every 90 days or immediately after any suspected exposure.
2. Never reuse development/staging secrets in production.
3. Rotating `JWT_SECRET` invalidates existing session tokens and forces re-authentication across active sessions.
4. Never place real secrets in source files, tests, commit messages, or application logs.

## 5. Pre-Production Checklist

- [ ] Strong random values configured for `JWT_SECRET` and `SSO_JWT_SECRET`.
- [ ] Strong non-default passwords set for `MSSQL_SA_PASSWORD` and `STUDENT_DB_PASSWORD`.
- [ ] `DB_ENCRYPT=true` and `DB_TRUST_SERVER_CERTIFICATE` verified for production SQL Server TLS.
- [ ] `SMTP_PASSWORD` configured if notification/OTP emails are active.
- [ ] Every `.env` file remains untracked in git.
- [ ] Distinct secrets isolated per environment.
