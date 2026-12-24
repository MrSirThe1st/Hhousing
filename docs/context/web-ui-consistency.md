# Web UI Consistency (web-manager)

Rules for **every** new or updated UI in `apps/web-manager`. Follow existing patterns; do not invent one-off loaders, buttons, or alert styles.

## Loading

Choose the smallest area that needs loading feedback. Reuse the SVGs in `universal-loading-state.tsx` and their existing motion and brand settings.

- **Full screen** — reserve the 40 px loader for initialization, session resolution and workspace switches where the destination is unavailable. Keep the shell usable during normal navigation. Only block interaction when it is unsafe to continue.
- **Page navigation** — colocate `loading.tsx` inside the shell. Use `DashboardOverviewSkeleton` or `TableSkeleton` with a matching list, detail, form, wizard, messages, overview or report layout. Keep known headings. Use `inset` when the parent supplies page padding.
- **Section** — use a rows or panel skeleton, or the existing chart placeholder, only for the first load. For an unknown shape, center `UniversalLoadingState size="compact"` inside the affected region and set its minimum height explicitly.
- **Actions** — use `PendingButton pending={busy}` with a stable label and the original validation constraints. Use `shared` for sibling buttons sharing a lock. Pending menu actions use the trigger. Native downloads and print links retain browser feedback.
- **Refresh** — keep current content, filters, inputs, scroll and valid pagination in place. Avoid a second indicator for the same action. Show empty states only after a successful empty response. Surface errors and clear pending flags on rejection. Use polite announcements, accessible labels and reduced-motion styles.

## Buttons and CTAs

Brand colors ([brand.md](./brand.md)):

| Role | Color | Usage |
|------|--------|--------|
| Primary action | `#0063fe` | Dashboard create/save/submit CTAs |
| Hover primary | `#0052d4` / `#0050d0` | Primary hover |
| Dark admin primary | `#010a19` (light) / white inverse (dark) | Admin shell actions that already use this pattern |
| Danger | red-600 family | Suspend / delete |

Use `hh-btn` from web-manager’s `actions.css` on buttons and action links. Use `hh-btn-primary` for the main action, with `hh-btn-admin` on dark admin CTAs. Use secondary or outline for alternatives, ghost for low emphasis, `hh-btn-destructive` for destructive text and `hh-btn-primary hh-btn-danger` for destructive confirmation. Standard height is 42 px, compact `hh-btn-sm` is 32 px. Preserve native disabled states and existing loading indicators.

Place page actions in `workspace-heading`, and cancellation before submission in `hh-form-actions`. Keep wizard back and forward actions separated. Use `ActionMenu` for grouped row actions. Give icon-only controls a French accessible name and matching title.

Use `UiIcon` (Lucide, 16 px, stroke 1.8) with the shared gap. Creation uses Plus. Use Pencil for editing, Trash2 for deletion, Download for downloads, Upload for imports, Search for search, Filter for filters, RefreshCw for refresh, ArrowLeft for back, Copy for duplication, Eye for details and X for close. Simple save, cancel and continue actions can remain text-only.

## Feedback (errors / success)

Prefer bordered alert blocks used across create panels:

```tsx
<div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
  {error}
</div>
```

```tsx
import CreateSuccessBanner from "./create-success-banner";

<CreateSuccessBanner
  message={message}
  links={[
    { href: `/dashboard/.../${createdId}`, label: "Voir la fiche" },
    { href: "/dashboard/...", label: "Retour à la liste" }
  ]}
/>
```

Avoid bare unstyled `text-red-600` paragraphs as the only error treatment on forms.

## Create / upload success UX

For **create** and **upload** flows (new property, unit, tenant, owner, expense, document, prestataire, etc.):

1. **Stay on the create page** — do not auto-redirect after success.
2. **Clear the form** so the user can add another immediately.
3. **Show a green success banner** via `CreateSuccessBanner` with a short confirmation message.
4. **Optional links** in the banner (not forced navigation): e.g. “Voir la fiche”, “Retour à la liste”, “Assigner des biens”, “Lancer un emménagement”.
5. **Exception — onboarding / guided wizards:** keep the existing continue redirect (e.g. first property → `/onboarding`, first tenant → lease move-in). Edit flows may still navigate to the detail page after save.

Reuse `CreateSuccessBanner` instead of inventing a one-off green alert + links block.

Already aligned examples: expense create, document upload panels, admin prestataire create, property/unit/tenant/owner create (non-onboarding).

## Layout and tables

- Page shell: title + short subtitle, then filters, then content.
- Use `hh-card` for information panels, `hh-card-header` for titles and actions, and `hh-kpi` for label/value pairs. Use links for navigable cards. Inside an existing card, prefer spacing or a divider over a second frame.
- Prefer `ResponsiveTable` with a mobile card renderer. Only enable `framed` outside a panel. Standalone tables use `hh-table` inside one `hh-table-frame` with local horizontal overflow when needed. Use `text-right` in responsive column definitions or `hh-number` on both header and body cells for amounts and counts. Keep text left, grouped actions at the end and pagination below the data.
- Display calendar days with `frenchDate` (JJ/MM/AAAA). Retain the reporting formatter, precision and currency code for each amount. Keep different currencies separate.
- Use `hh-tabs` with `aria-current="page"` on active links or `aria-pressed` on filter buttons. Keep permission and URL checks in the caller.
- Use `StatusBadge` with a French label. Positive states use green, pending or warning states amber, critical states red and inactive states grey. Retain distinctions such as issued and partially paid.
- Render one `EmptyState` after loading. Use the default for an empty dataset, `filtered` when criteria exclude records and `unavailable` when data cannot be shown. Keep creation actions permission-gated.
- List pages stay **list-only**; create/edit live on nested routes (see tenants / Prestataires).
- Landlord Prestataires uses nested routes under `/dashboard/prestataires` with an **in-page** subnav (Par bien / Catalogue / Mes prestataires) — do not add nested sidebar items for this.
- Reuse shared inputs (`CitySelect`, `PhoneInput`, etc.) instead of one-off controls.

## Form controls

- Workspace shells use `.hh-fields` and `app/form-controls.css`. Use native input types and textareas with layout classes only. Shared select controls reserve space for the Lucide chevron. Use `type="search"` for the shared search icon and native clear action.
- Keep a visible French label, connected by nesting or `htmlFor`. Mark optional fields with “(facultatif)” or its grammatical equivalent. Link `.hh-hint` and `.hh-error` via `aria-describedby`, mark invalid fields with `aria-invalid`, and announce form errors with `role="alert"`.
- Reuse `CitySelect`, `ProvinceSelect`, `PhoneInput` and existing filter constants. Use `DateInput` for calendar dates. Operators enter JJ/MM/AAAA, while handlers and named form fields receive YYYY-MM-DD. Keep month-only and local date-time inputs native.
- Use `FileUpload` with the existing file state, accept restrictions and change handler. Enable `preview` for images without a separate preview. Use `externalGallery` only when the parent already manages previews and removal. Keep validation and storage in the existing handlers.

## Selection controls

- Use `StandardSelect` for currencies, statuses, payment frequencies and other short lists. It keeps native mobile and keyboard behaviour, named form values, and validation.
- Use `SearchableSelect` for long record lists. Supply a French label, a stable record ID, the primary label and secondary information where names can collide. Use `SearchableMultiSelect` only where the existing workflow accepts multiple records. Keep bulk selection limited to the visible results if the previous workflow did so.
- Use `SelectionModal` when users need to compare records before choosing. Keep the draft selection and filters separate from the form value. In the move-in wizard, show the chosen property's units with availability, rent and floor when known. Commit the draft only upon confirmation.
- Search ignores case and accents. Keep focus and keyboard navigation available, distinguish loading from no results, and preserve selected records when filters change. Keep user-editable inputs and business validation in the parent form.
- For scoped data already loaded by the page, filter the available options in the browser. Keep existing server-side search and pagination for large directories. Use the same scoped endpoint if a future picker needs remote results. Keep native calendar selectors and in-table selection where the table itself provides the context for the action.

## Language and copy

- French-first UI labels ([brand.md](./brand.md)).
- Keep trust/status vocabulary consistent where a feature already defined it.

## Checklist before shipping UI

1. `loading.tsx` present for new dashboard/admin list routes that fetch server data.
2. Actions show one localized pending state, prevent duplicate submissions and recover on failure.
3. Primary/danger buttons match sibling screens in the same shell.
4. Errors/success use the shared alert pattern; create/upload success stays on page, clears fields, and uses `CreateSuccessBanner` with optional links (except onboarding continue redirects).
5. No new loader/spinner component without an explicit product decision.
