-- Profile photos and curated EduSoko avatar library.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('profile-avatars','profile-avatars',true,3145728,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true,file_size_limit=3145728,allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "Users upload their own profile avatar" on storage.objects;
create policy "Users upload their own profile avatar"
on storage.objects for insert to authenticated
with check (bucket_id='profile-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);

drop policy if exists "Users update their own profile avatar" on storage.objects;
create policy "Users update their own profile avatar"
on storage.objects for update to authenticated
using (bucket_id='profile-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text)
with check (bucket_id='profile-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);

drop policy if exists "Users delete their own profile avatar" on storage.objects;
create policy "Users delete their own profile avatar"
on storage.objects for delete to authenticated
using (bucket_id='profile-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);

drop policy if exists "Anyone can view profile avatars" on storage.objects;
create policy "Anyone can view profile avatars"
on storage.objects for select to anon,authenticated
using (bucket_id='profile-avatars');

comment on column public.profiles.avatar_url is 'Public profile avatar URL; may be a curated EduSoko avatar or a user-uploaded image.';


-- Let conversation participants see only the public identity fields needed for messaging.
drop policy if exists "Conversation participants can view profile identity" on public.profiles;
create policy "Conversation participants can view profile identity"
on public.profiles for select to authenticated
using (
  id=(select auth.uid())
  or exists (
    select 1 from public.conversations c
    where (c.buyer_id=(select auth.uid()) and c.seller_id=profiles.id)
       or (c.seller_id=(select auth.uid()) and c.buyer_id=profiles.id)
  )
);
