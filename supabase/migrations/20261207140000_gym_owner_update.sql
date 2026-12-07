-- 대표는 내 정보(/admin/me)에서 체육관 이름·대표 번호·위치를 고친다. 직원·키오스크는 읽기만 (can_write = 그 체육관의 대표)
create policy "owner update gym" on public.gyms for update to authenticated
  using (public.can_write(id)) with check (public.can_write(id));
grant update (name, phone, address, address_detail) on public.gyms to authenticated;
