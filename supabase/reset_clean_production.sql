-- =====================================================================
-- DAMENA ERP: Clean Production Database Reset
-- Clears all operational, test, and seed data, resets stock to 0,
-- and deletes all user profiles & auth users.
-- =====================================================================

TRUNCATE TABLE
  public.sale_lines,
  public.sales,
  public.service_payments,
  public.production_materials,
  public.production_runs,
  public.inventory_movements
RESTART IDENTITY CASCADE;

DELETE FROM public.expenses;
DELETE FROM public.payroll_records;
DELETE FROM public.employees;
DELETE FROM public.machinery;
DELETE FROM public.owner_edit_log;
DELETE FROM public.production_alert_resolutions;

-- Reset product stock balances to 0
UPDATE public.products SET stock_on_hand = 0;

-- Reset invoice sequence
ALTER SEQUENCE IF EXISTS public.invoice_number_seq RESTART WITH 1;

-- Clear profiles & auth users (if run as postgres/service_role in SQL Editor)
DELETE FROM public.profiles;
DELETE FROM auth.users;
