-- ==============================================================================
-- STEAV LUXURY E-COMMERCE — SENSITIVE BUSINESS & DATABASE AUDIT TRIGGERS
-- Target: Supabase Cloud PostgreSQL (Requires public.security_events table)
-- Reversible: See ROLLBACK section at bottom.
-- Non-blocking: Wrapped in EXCEPTION WHEN OTHERS so checkout/admin ops never fail.
-- ==============================================================================

-- 1. Audit Product Price Changes
CREATE OR REPLACE FUNCTION public.audit_product_price_change()
RETURNS TRIGGER AS $$
DECLARE
  v_is_admin boolean;
  v_actor_email text;
BEGIN
  IF NEW.price IS DISTINCT FROM OLD.price THEN
    v_is_admin := public.is_admin();
    v_actor_email := coalesce(auth.jwt() ->> 'email', 'service_role');
    BEGIN
      INSERT INTO public.security_events (
        event_type, severity, source_ip, endpoint, user_id,
        event_details, detection_reason, action_taken, correlation_id
      ) VALUES (
        'PRODUCT_PRICE_CHANGED',
        CASE WHEN v_is_admin OR v_actor_email = 'service_role' THEN 'INFO' ELSE 'HIGH' END,
        NULL,
        'db:public.products',
        auth.uid(),
        jsonb_build_object(
          'product_id', NEW.id,
          'product_name', left(coalesce(NEW.name, ''), 120),
          'old_price', OLD.price,
          'new_price', NEW.price,
          'actor_email', v_actor_email,
          'authorized_admin', v_is_admin
        ),
        'Catalog product price updated',
        CASE WHEN v_is_admin OR v_actor_email = 'service_role' THEN 'Authorized DB update logged' ELSE 'Unauthorized price change detected' END,
        'db_prod_' || substr(md5(random()::text || clock_timestamp()::text), 1, 12)
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS tr_audit_product_price_change ON public.products;
CREATE TRIGGER tr_audit_product_price_change
AFTER UPDATE ON public.products
FOR EACH ROW
EXECUTE FUNCTION public.audit_product_price_change();

-- 2. Audit Order Payment Status Changes
CREATE OR REPLACE FUNCTION public.audit_order_payment_status_change()
RETURNS TRIGGER AS $$
DECLARE
  v_is_admin boolean;
  v_actor_email text;
BEGIN
  IF NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
    v_is_admin := public.is_admin();
    v_actor_email := coalesce(auth.jwt() ->> 'email', 'service_role');
    BEGIN
      INSERT INTO public.security_events (
        event_type, severity, source_ip, endpoint, user_id,
        event_details, detection_reason, action_taken, correlation_id
      ) VALUES (
        'ORDER_PAYMENT_STATUS_CHANGED',
        CASE WHEN v_is_admin OR v_actor_email = 'service_role' THEN 'INFO' ELSE 'CRITICAL' END,
        NULL,
        'db:public.orders',
        auth.uid(),
        jsonb_build_object(
          'order_number', NEW.order_number,
          'old_payment_status', OLD.payment_status,
          'new_payment_status', NEW.payment_status,
          'total', NEW.total,
          'actor_email', v_actor_email,
          'authorized_admin', v_is_admin
        ),
        'Order payment status modified in database',
        CASE WHEN v_is_admin OR v_actor_email = 'service_role' THEN 'Authorized settlement logged' ELSE 'Unexpected payment status change' END,
        'db_ord_' || substr(md5(random()::text || clock_timestamp()::text), 1, 12)
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS tr_audit_order_payment_status ON public.orders;
CREATE TRIGGER tr_audit_order_payment_status
AFTER UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.audit_order_payment_status_change();

-- 3. Audit Profile Role Changes
CREATE OR REPLACE FUNCTION public.audit_profile_role_change()
RETURNS TRIGGER AS $$
DECLARE
  v_actor_email text;
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    v_actor_email := coalesce(auth.jwt() ->> 'email', 'service_role');
    BEGIN
      INSERT INTO public.security_events (
        event_type, severity, source_ip, endpoint, user_id,
        event_details, detection_reason, action_taken, correlation_id
      ) VALUES (
        'USER_ROLE_CHANGED',
        'HIGH',
        NULL,
        'db:public.profiles',
        auth.uid(),
        jsonb_build_object(
          'target_user_id', NEW.id,
          'target_email', NEW.email,
          'old_role', OLD.role,
          'new_role', NEW.role,
          'actor_email', v_actor_email
        ),
        'User role modified in public.profiles',
        'Role change audited',
        'db_role_' || substr(md5(random()::text || clock_timestamp()::text), 1, 12)
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS tr_audit_profile_role_change ON public.profiles;
CREATE TRIGGER tr_audit_profile_role_change
AFTER UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.audit_profile_role_change();

-- ==============================================================================
-- ROLLBACK INSTRUCTIONS:
--   DROP TRIGGER IF EXISTS tr_audit_product_price_change ON public.products;
--   DROP FUNCTION IF EXISTS public.audit_product_price_change();
--   DROP TRIGGER IF EXISTS tr_audit_order_payment_status ON public.orders;
--   DROP FUNCTION IF EXISTS public.audit_order_payment_status_change();
--   DROP TRIGGER IF EXISTS tr_audit_profile_role_change ON public.profiles;
--   DROP FUNCTION IF EXISTS public.audit_profile_role_change();
-- ==============================================================================
