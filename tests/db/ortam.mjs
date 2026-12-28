// Supabase ortamının küçük bir kopyası. Testler gerçek veritabanına dokunmaz.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'node:fs';
export const ADMIN='11111111-1111-4111-8111-111111111111', ALI='22222222-2222-4222-8222-222222222222', AYSE='33333333-3333-4333-8333-333333333333';
export async function base(){
  const db = new PGlite({ extensions:{ pgcrypto } });
  // Supabase ortamının küçük bir kopyası: roller, varsayılan izinler, auth ve storage şemaları
  await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema extensions; create extension pgcrypto schema extensions;
  grant usage on schema public, extensions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  create schema auth; grant usage on schema auth to anon, authenticated;
  create table auth.users(id uuid primary key default gen_random_uuid(), email text, encrypted_password text, raw_user_meta_data jsonb, created_at timestamptz default now());
  create table auth.identities(id uuid default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, provider text, provider_id text, identity_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
  grant execute on function auth.uid() to public;
  create schema storage; grant usage on schema storage to anon, authenticated;
  create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text, created_at timestamptz default now());
  alter table storage.objects enable row level security;
  grant all on storage.objects to anon, authenticated;
  create publication supabase_realtime;
  `);
  return db;
}
export const sql = (p)=>fs.readFileSync(p,'utf8');
export async function addUser(db,id,email,meta){
  await db.query('insert into auth.users(id,email,raw_user_meta_data) values ($1,$2,$3)',[id,email,JSON.stringify(meta)]);
}
export async function as(db, who, fn){
  return db.transaction(async tx=>{
    await tx.exec(`set local role ${who? 'authenticated':'anon'}`);
    await tx.query(`select set_config('request.jwt.claim.sub',$1,true)`,[who??'']);
    return fn(tx);
  });
}
