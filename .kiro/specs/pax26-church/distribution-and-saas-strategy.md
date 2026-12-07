# Distribution & SaaS Strategy

## Self-service onboarding
```mermaid
flowchart LR
  A[Visit pax26.com/church] --> B[Create owner account]
  B --> C[Register church<br/>name, slug, timezone]
  C --> D[Verify email/phone]
  D --> E[Configure profile<br/>logo, schedules]
  E --> F[Invite workers]
  F --> G[Choose plan<br/>Starter free]
  G --> H[Connect WhatsApp<br/>Embedded Signup or manual]
  H --> I[Import members CSV]
  I --> J[Live]
```
- No manual app/database/deployment per church: onboarding writes one Church doc; everything
  else derives from it.
- Starter plan: free, 1 campus, 150 members, 2 staff, 500 WhatsApp msgs/mo, core modules
  (membership, visitors, follow-up, announcements).

## Plans (defaults, stored in DB — changeable without code)
| | Starter | Growth | Pro | Enterprise |
|---|---|---|---|---|
| Members | 100 | 1,000 | 5,000 | unlimited |
| Staff | 1 | 10 | 25 | unlimited |
| Campuses | 1 | 2 | 5 | unlimited |
| WA msgs/mo | 100 | 3,000 | 15,000 | custom |
| Departments | 3 | 15 | unlimited | unlimited |
| Modules | core | +attendance, events | +pastoral, sermons, AI | all, SSO, dedicated support |
| Storage | 1GB | 10GB | 50GB | custom |
| Price (NGN/mo) | free | 7,500 | 25,000 | quote |

### Platform-admin quota overrides (owner requirement)
`Church.subscription.overrides` — grantable only by the platform super admin (pax26-admin
panel or platform API), stacks on top of plan limits:
```
overrides: { extraWhatsappMessages: 500, extraStaff: 2, extraMembers: 200, notes: "Founder's church", grantedBy, grantedAt }
```
Effective limit = plan limit + override. Every grant/revoke writes an AuditLog entry.
Example: Starter church (100 msgs) with `extraWhatsappMessages: 500` → 600/month.

Entitlements enforced centrally (`requireEntitlement`), never inside module business logic.

## Public church portals
- `pax26.com/church/[slug]` now; `churchname.pax26.com` subdomain middleware (Host header →
  churchId) in Phase 6; custom domains (CNAME + auto TLS via Vercel domains API) later.
- Portal content strictly from explicitly-published fields.

## White-label / reseller (architecture hooks only)
- `Church.branding` (logo, colors, name shown), `Church.resellerId` nullable → future
  partner portal manages multiple churches; `Church.dbOverride` for dedicated DB tier.

## International readiness
- `Church.country`, `timezone`, `currency` (NGN now; plans priced per currency later),
  phone E.164 normalization on all inputs, i18n strings extracted from day one for
  member-facing surfaces (visitor form, portal).

## Mobile
- Phase 6+: Expo app (existing `pax26-mobile` toolchain) consuming the same versioned API
  with bearer tokens; member-facing features only (view events, register, give-info), staff
  dashboard stays web-first.
