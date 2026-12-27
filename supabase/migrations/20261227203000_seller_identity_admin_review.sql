-- Admin review controls for encrypted seller identity submissions.
drop policy if exists "Admins update seller identity records" on public.seller_identity_records;
create policy "Admins update seller identity records"
on public.seller_identity_records for update to authenticated
using (public.is_app_admin())
with check (public.is_app_admin());

create or replace function public.review_seller_identity(
  p_user_id uuid,
  p_status text,
  p_reviewer_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_app_admin() then
    raise exception 'Administrator access required.';
  end if;
  if p_status not in ('approved','rejected') then
    raise exception 'Invalid review decision.';
  end if;
  if char_length(trim(coalesce(p_reviewer_note,''))) < 5 then
    raise exception 'A reviewer note is required.';
  end if;

  update public.seller_identity_records
  set status = p_status,
      reviewer_note = left(trim(p_reviewer_note),500),
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where user_id = p_user_id;

  if not found then
    raise exception 'Seller identity record not found.';
  end if;
end;
$$;

revoke all on function public.review_seller_identity(uuid,text,text) from public;
grant execute on function public.review_seller_identity(uuid,text,text) to authenticated;
