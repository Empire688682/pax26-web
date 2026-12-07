# Database Schema (MongoDB/Mongoose)

All church collections are prefixed `church_` implicitly via model names and every
tenant-scoped document carries a required, indexed `churchId: ObjectId → Church`.
MVP scope marked (P1)(P2)(P3)(P4)(P5). Fields listed as required/optional, sensitive marked 🔒.

## Church (P1)
- required: name, slug (unique), timezone (IANA), country (default NG), ownerStaffId
- optional: logoUrl, branding{colors}, address, phone, email, denomination, churchType,
  serviceSchedules[{name, weekday, time}], languages[], status{active|suspended}
- whatsapp{} — same shape as User.whatsapp (accessToken 🔒, wabaId, phoneNumberId, displayPhone, connected)
- modules{} — feature flags per module
- subscription{ plan, startedAt, expiresAt, autoRenew, entitlementsCache,
  overrides{ extraWhatsappMessages, extraStaff, extraMembers, notes, grantedBy, grantedAt } }
  // overrides: platform-admin grants stacked on plan limits (owner-approved design)
- Index: slug unique. Sensitive: accessToken (encrypt at rest, see security doc).

## ChurchStaff (P1)
- required: churchId, name, email (unique per church: compound idx {churchId,email}),
  passwordHash 🔒, role, status
- optional: phone, avatarUrl, inviteToken 🔒, inviteTokenExpiry, inviteAcceptedAt, lastLoginAt
- Custom roles stored on Church.customRoles[{key, name, permissions[]}].

## Campus (P1, optional use)
- churchId, name, address, isDefault.

## Member (P2)
- required: churchId, fullName, status enum[visitor,new,active,inactive,transferred,archived]
- optional: phone (idx, compound unique {churchId,phone} sparse), email, gender, dob,
  photoUrl, address, joinedAt, campusId, householdId, emergencyContact{}, notes 🔒 (restricted),
  source (import/manual/converted), consentFlags{whatsapp,email}
- history[{field, from, to, byStaffId, at}]
- departments[] populated via DepartmentMembership (below).
- Sensitive: notes, emergencyContact, dob.

## Household (P2)
- churchId, name, headMemberId, members[] (denormalized ids only), address.

## Visitor (P2)
- churchId, fullName, phone, email, firstVisitDate, visitCount, source enum[qr,form,manual],
  consent{contact:boolean, channels:[], recordedAt, evidenceRef}, assignedTo (staffId),
  status enum[new,contacting,returning,converted,lost], photoUrl.
- Unique: {churchId, phone} sparse.

## VisitorFollowUp (P2)
- churchId, visitorId, officerStaffId, tasks[{dueAt, type, status, completedAt, outcome}],
  activityLog[{at, channel, note, byStaffId}] 🔒, nextActionAt, isOverdue, escalationCount.

## Department (P3)
- churchId, name, slug (unique per church), description, leaderStaffId (or memberLeadId), isActive.

## DepartmentMembership (P3)
- churchId, departmentId, memberId, role enum[member,volunteer,leader], joinedAt.
- Unique {departmentId, memberId}.

## DutyRoster / VolunteerTask (P3)
- churchId, departmentId, title, assignees[], eventOrServiceId?, date, status, notes.

## ServiceSession (P3)
- churchId, name (Sunday/Midweek/…), recurringRule, campusId, startTime, endTime, active.

## Attendance (P3)
- churchId, sessionId, date, memberId (nullable for anonymous), checkinMethod enum[qr,manual,list],
  checkedInAt, checkedInBy, dedupeKey (sessionId+date+memberId, unique).
- Aggregate counts doc for anonymous/quick counts.

## Event (P3) / EventRegistration (P3)
- Event: churchId, title, category, startAt, endAt, location, isPublic, description, bannerUrl.
- Registration: churchId, eventId, memberId|guest{...}, ticketCode (unique per church), status.

## PrayerRequest (P4) 🔒
- churchId, requester{memberId|anonymous}, category, content (restricted visibility),
  status, assigneeStaffId, isPublicToPrayerTeam, createdAt. Never exported without pastoral perm.

## PastoralCase (P4) 🔒
- churchId, subject ref (member), type enum[prayer,welfare,counselling], status,
  notes[{byStaffId, at, body}] (restricted), appointments[].

## Sermon (P4) / SermonTranscript (P4)
- Sermon: churchId, title, preacher, serviceDate, bibleRefs[], audioUrl, videoUrl,
  summary, discussionQuestions[], tags[], published.
- Transcript: sermonId, segments[{t, text}], searchText (for RAG).

## MediaAsset (P5) / MediaTask (P5)
- Asset: churchId, cloudinaryRef, type, tags, usedIn[].
- Task: churchId, title, assignee, type enum[photo,video,design,social], dueAt, status, approval.

## Broadcast (P2) / BroadcastRecipient (P2)
- Broadcast: churchId, channel, templateId, segment (query snapshot), status enum[draft,pending_approval,approved,sending,done,failed], stats{sent,delivered,failed}, scheduledAt, approvedBy.
- Recipient: churchId, broadcastId, memberId, phone, waMessageId, status enum[queued,sent,delivered,read,failed,opted_out], attempts, lastError. Idempotency unique {broadcastId, memberId}.

## MessageTemplate (P2)
- churchId, channel, name, category, language, components, status enum[draft,submitted,approved,rejected] (Meta template state), metaTemplateId.

## ConsentRecord (P2)
- churchId, subjectRef (member/visitor), channel, granted, evidence, recordedAt. Immutable, append-only.

## CommunicationPreference (P2)
- On Member (or standalone per member): whatsappOptIn, emailOptIn, quietHours, optOutAt.

## AutomationWorkflow (P2) / AutomationExecution (P2)
- Workflow: churchId, trigger, conditions, steps[{action, delay, params}], isActive.
- Execution: churchId, workflowId, eventId, idempotencyKey (unique), status enum[pending,running,done,failed,skipped], attempts, logs[].

## ChurchSubscription (P1) / ChurchPayment (P6)
- Subscription: churchId, planKey, cycle enum[monthly,annual], startedAt, expiresAt, status, entitlements snapshot.
- Payment: churchId, provider, reference (unique, reuse Flutterwave tx_ref pattern), amount, currency, status, meta.

## AuditLog (P1)
- churchId, actorType enum[staff,system,platform], actorId, action, entity, entityId,
  before/after (redacted for 🔒 fields), ip, at. Retention 24 months. Write-only.

## Notification (P3)
- churchId, audience (staffId|role), type, payload, readAt.

## Naming & conventions
- Model files in `src/server/church/<module>/model.js` (NOT the legacy `src/app/ults/models/` —
  admin backend shares that path; church models must not leak there).
- All timestamps: UTC; display in Church.timezone.
- References: use ObjectId refs; never embed other tenants' data.
