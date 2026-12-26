begin;

alter table public.documents
  add column title text check (title is null or length(btrim(title)) between 1 and 180),
  add column description text check (description is null or length(description) <= 2000),
  add column expires_on date,
  add column archived_at timestamptz,
  add column version_number integer not null default 1 check (version_number > 0),
  add column version_uploaded_at timestamptz,
  add constraint documents_organization_document_unique unique (organization_id, id);

create table public.document_versions (
  organization_id text not null,
  document_id text not null,
  version_number integer not null check (version_number > 0),
  file_name text not null,
  file_url text not null,
  file_size bigint not null,
  mime_type text not null,
  attachment_type text,
  attachment_id text,
  uploaded_at timestamptz not null,
  primary key (organization_id, document_id, version_number),
  foreign key (organization_id, document_id)
    references public.documents (organization_id, id) on delete restrict
);

alter table public.document_versions enable row level security;
revoke all on public.document_versions from anon, authenticated;

commit;
