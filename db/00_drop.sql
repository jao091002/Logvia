-- SVC Logvia — reset de DESENVOLVIMENTO. Apaga todo o schema public.
-- Nunca rode em produção.
DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;
