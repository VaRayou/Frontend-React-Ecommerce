import React, { useState, useEffect, useMemo } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useForm, type UseFormRegisterReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  motion,
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  useAnimationControls,
  type Variants,
} from "framer-motion";
import {
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  Check,
  CheckCircle2,
  ShoppingBag,
  ShieldCheck,
  Loader2,
} from "lucide-react";
import { useAuthStore } from "../../store/useAuthStore";
import { useUIStore } from "../../store/useUIStore";
import { supabase } from "../../services/supabase";
import { ToastNotification } from "../../components/common/ToastNotification";
import { LUXURY_EASE, SPRING_SNAPPY } from "../../utils/motionConfig";

/* ------------------------------------------------------------------ */
/* Schemas                                                             */
/* ------------------------------------------------------------------ */
const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  rememberMe: z.boolean().optional(),
});

const registerSchema = z
  .object({
    fullName: z.string().min(3, "Full name must be at least 3 characters"),
    email: z.string().email("Enter a valid email address"),
    phone: z.string().optional(),
    password: z
      .string()
      .min(10, "Password must be at least 10 characters")
      .regex(/[a-zA-Z]/, "Must include at least one letter")
      .regex(/[0-9]/, "Must include at least one number"),
    confirmPassword: z.string().min(10, "Please confirm your password"),
    agreeTerms: z
      .boolean()
      .refine((val) => val === true, "Please accept the Terms of Service"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type LoginFormData = z.infer<typeof loginSchema>;
type RegisterFormData = z.infer<typeof registerSchema>;
type Mode = "login" | "register";

interface AuthProps {
  initialMode?: Mode;
}

/* ------------------------------------------------------------------ */
/* Motion config                                                       */
/* ------------------------------------------------------------------ */
const PANEL_SPRING = { type: "spring", stiffness: 140, damping: 22, mass: 0.9 } as const;

const formContainerVariants: Variants = {
  hidden: (isRegister: boolean) => ({
    opacity: 0,
    x: isRegister ? -28 : 28,
    filter: "blur(6px)",
  }),
  show: {
    opacity: 1,
    x: 0,
    filter: "blur(0px)",
    transition: {
      duration: 0.42,
      ease: LUXURY_EASE,
      staggerChildren: 0.05,
      delayChildren: 0.08,
    },
  },
  exit: (isRegister: boolean) => ({
    opacity: 0,
    x: isRegister ? 20 : -20,
    filter: "blur(4px)",
    transition: { duration: 0.2, ease: "easeOut" },
  }),
};

const fieldVariants: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.36, ease: LUXURY_EASE } },
};

const COPY = {
  login: {
    badge: "Patron Portal",
    title: "Architectural tailoring, delivered effortlessly.",
    body: "Track live orders, download official tax invoices, and check out in seconds with NBC Bakong KHQR.",
    image:
      "https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=1600&q=85",
  },
  register: {
    badge: "Private Membership",
    title: "Join the house for private drops and instant checkout.",
    body: "Create your account to save your wardrobe wishlist, track shipments in real time, and pay seamlessly in USD or KHR.",
    image:
      "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1600&q=85",
  },
} as const;

const inputClass =
  "w-full h-11 px-3.5 rounded-xl bg-white border border-neutral-200 hover:border-neutral-300 focus:border-[#0A0A0A] focus:ring-4 focus:ring-black/[0.06] outline-none text-sm text-[#0A0A0A] placeholder:text-neutral-400 transition-all duration-150";

/* ------------------------------------------------------------------ */
/* Small building blocks                                               */
/* ------------------------------------------------------------------ */

/** Headline whose words rise out of a mask one after another. */
const RevealHeadline: React.FC<{ text: string }> = ({ text }) => (
  <h2 className="text-4xl xl:text-[42px] font-semibold tracking-[-0.03em] leading-[1.08] text-white">
    {text.split(" ").map((word, i) => (
      <span key={i} className="inline-block overflow-hidden align-bottom pb-[0.08em]">
        <motion.span
          className="inline-block"
          initial={{ y: "110%" }}
          animate={{ y: "0%" }}
          transition={{ duration: 0.6, delay: 0.12 + i * 0.045, ease: LUXURY_EASE }}
        >
          {word}&nbsp;
        </motion.span>
      </span>
    ))}
  </h2>
);

/** Label + control + error that expands/collapses instead of popping in. */
const Field: React.FC<{
  label: string;
  htmlFor: string;
  error?: string;
  optional?: boolean;
  children: React.ReactNode;
}> = ({ label, htmlFor, error, optional, children }) => (
  <motion.div variants={fieldVariants}>
    <label htmlFor={htmlFor} className="block text-xs font-medium text-neutral-700 mb-1.5">
      {label}
      {optional && <span className="text-neutral-400 font-normal"> (optional)</span>}
    </label>
    {children}
    <AnimatePresence initial={false}>
      {error && (
        <motion.p
          role="alert"
          initial={{ opacity: 0, height: 0, y: -4 }}
          animate={{ opacity: 1, height: "auto", y: 0 }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.2 }}
          className="overflow-hidden text-xs text-rose-600 pt-1.5"
        >
          {error}
        </motion.p>
      )}
    </AnimatePresence>
  </motion.div>
);

const PasswordInput: React.FC<{
  id: string;
  reg: UseFormRegisterReturn;
  placeholder: string;
  autoComplete: string;
}> = ({ id, reg, placeholder, autoComplete }) => {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className={`${inputClass} pr-11`}
        {...reg}
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-[#0A0A0A] transition-colors cursor-pointer rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-black"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={show ? "off" : "on"}
            initial={{ opacity: 0, rotate: -25, scale: 0.7 }}
            animate={{ opacity: 1, rotate: 0, scale: 1 }}
            exit={{ opacity: 0, rotate: 25, scale: 0.7 }}
            transition={{ duration: 0.14 }}
            className="block"
          >
            {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </motion.span>
        </AnimatePresence>
      </button>
    </div>
  );
};

type ButtonState = "idle" | "loading" | "success";

/** Submit button that morphs: label -> spinner -> lime check. */
const SubmitButton: React.FC<{
  state: ButtonState;
  label: string;
  loadingLabel: string;
  successLabel: string;
  className?: string;
}> = ({ state, label, loadingLabel, successLabel, className = "" }) => (
  <motion.button
    variants={fieldVariants}
    whileHover={state === "idle" ? { scale: 1.015 } : undefined}
    whileTap={state === "idle" ? { scale: 0.975 } : undefined}
    transition={SPRING_SNAPPY}
    type="submit"
    disabled={state !== "idle"}
    className={`btn-shimmer relative overflow-hidden w-full h-11 rounded-xl font-semibold text-sm cursor-pointer transition-colors duration-300 group focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black ${
      state === "success"
        ? "bg-[#D6FF00] text-black"
        : "bg-[#0A0A0A] hover:bg-neutral-800 text-white disabled:opacity-80"
    } ${className}`}
  >
    <AnimatePresence mode="wait" initial={false}>
      <motion.span
        key={state}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        transition={{ duration: 0.18 }}
        className="flex items-center justify-center gap-2"
      >
        {state === "loading" && (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            {loadingLabel}
          </>
        )}
        {state === "success" && (
          <>
            <motion.span
              initial={{ scale: 0, rotate: -90 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 420, damping: 16 }}
            >
              <CheckCircle2 className="w-4 h-4" />
            </motion.span>
            {successLabel}
          </>
        )}
        {state === "idle" && (
          <>
            {label}
            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </>
        )}
      </motion.span>
    </AnimatePresence>
  </motion.button>
);

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */
export const Login: React.FC<AuthProps> = ({ initialMode }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { login, register: registerUser } = useAuthStore();
  const { showToast } = useUIStore();
  const shake = useAnimationControls();

  // URL is the single source of truth for the active tab
  const path = location.pathname.toLowerCase();
  const mode: Mode = path.includes("register")
    ? "register"
    : path.includes("login")
      ? "login"
      : initialMode || "login";
  const isRegister = mode === "register";

  const [isResetting, setIsResetting] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const { user, isAuthenticated } = useAuthStore.getState();
    if (isAuthenticated && (user?.isAdmin || user?.role === "admin")) {
      navigate("/admin/dashboard", { replace: true });
    }
  }, [navigate]);

  const from =
    typeof location.state?.from === "string"
      ? location.state.from
      : location.state?.from?.pathname || "/";
  const isRedirectedForPurchase = Boolean(location.state?.from);

  const loginForm = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", rememberMe: true },
  });

  const registerForm = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: "",
      email: "",
      phone: "",
      password: "",
      confirmPassword: "",
      agreeTerms: true,
    },
  });

  const watchedEmail = loginForm.watch("email");
  const pw = registerForm.watch("password") || "";
  const pwConfirm = registerForm.watch("confirmPassword") || "";

  const passwordChecks = useMemo(() => {
    const hasLength = pw.length >= 10;
    const hasLetter = /[a-zA-Z]/.test(pw);
    const hasNumber = /[0-9]/.test(pw);
    const hasSymbol = /[^A-Za-z0-9]/.test(pw);
    const matches = pwConfirm.length > 0 && pw === pwConfirm;

    let score = 0;
    if (pw.length >= 6) score++;
    if (hasLength) score++;
    if (hasLetter && hasNumber) score++;
    if (hasSymbol || pw.length >= 14) score++;

    const labels = ["", "Weak", "Fair", "Good", "Strong"];
    const colors = ["bg-neutral-200", "bg-rose-500", "bg-amber-500", "bg-emerald-500", "bg-neutral-900"];
    return {
      hasLength,
      hasLetter,
      hasNumber,
      matches,
      score,
      label: labels[score] || "",
      barColor: colors[score] || "bg-neutral-900",
    };
  }, [pw, pwConfirm]);

  const handleSwitchMode = (target: Mode) => {
    if (target === mode) return;
    if (target === "register") {
      const email = loginForm.getValues("email");
      if (email && !registerForm.getValues("email")) {
        registerForm.setValue("email", email);
      }
    } else {
      const email = registerForm.getValues("email");
      if (email && !loginForm.getValues("email")) {
        loginForm.setValue("email", email);
      }
    }
    setResetSent(false);
    navigate(target === "register" ? "/register" : "/login", {
      replace: true,
      state: location.state,
    });
  };

  const failShake = () => shake.start({ x: [0, -9, 9, -6, 6, 0], transition: { duration: 0.42 } });

  const finish = async (destination: string) => {
    setSuccess(true);
    await new Promise((r) => setTimeout(r, 700));
    navigate(destination, { replace: true });
  };

  const onLoginSubmit = async (data: LoginFormData) => {
    const res = await login(data.email, data.password);
    if (!res.success) {
      showToast(res.message || "Invalid email or password", "error");
      failShake();
      return;
    }
    const currentUser = useAuthStore.getState().user;
    if (currentUser?.isAdmin || currentUser?.role === "admin") {
      showToast(`Welcome back, ${currentUser.name || data.email.split("@")[0]}`, "success");
      await finish(from && from !== "/" && from.startsWith("/admin") ? from : "/admin/dashboard");
      return;
    }
    showToast(`Signed in as ${data.email.split("@")[0]}`, "success");
    await finish(from);
  };

  const onRegisterSubmit = async (data: RegisterFormData) => {
    const res = await registerUser(data.fullName, data.email, data.password, data.phone || "");
    if (!res.success) {
      showToast(res.message || "Could not create account", "error");
      failShake();
      return;
    }
    showToast(`Welcome to STEAV Paris, ${data.fullName}`, "success");
    await finish(from);
  };

  const handleForgotPassword = async () => {
    const email = (watchedEmail || "").trim();
    if (!email || !email.includes("@")) {
      showToast("Enter your email address first to receive a reset link.", "info");
      loginForm.setFocus("email");
      return;
    }
    setIsResetting(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) {
        showToast(error.message || "Could not send reset email.", "error");
      } else {
        setResetSent(true);
        showToast(`Password reset link sent to ${email}`, "success");
      }
    } catch {
      showToast("Unable to send reset email right now.", "error");
    } finally {
      setIsResetting(false);
    }
  };

  const btnState = (submitting: boolean): ButtonState =>
    success ? "success" : submitting ? "loading" : "idle";

  const copy = COPY[mode];
  const le = loginForm.formState.errors;
  const re = registerForm.formState.errors;

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup>
        <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-2 bg-white text-[#0A0A0A] selection:bg-[#D6FF00] selection:text-black overflow-x-hidden">
          {/* ============ EDITORIAL PANEL (glides left <-> right) ============ */}
          <motion.div
            layout="position"
            transition={PANEL_SPRING}
            className={`relative hidden lg:flex flex-col justify-between bg-[#0A0A0B] text-white p-12 xl:p-16 overflow-hidden will-change-transform ${
              isRegister ? "lg:order-2" : "lg:order-1"
            }`}
          >
            {/* Image: new photo is wiped in over the old one, then settles */}
            <AnimatePresence initial={false}>
              <motion.img
                key={mode}
                src={copy.image}
                alt=""
                initial={{ clipPath: "inset(0 0 100% 0)", scale: 1.14, opacity: 0.56 }}
                animate={{ clipPath: "inset(0 0 0% 0)", scale: 1, opacity: 0.56 }}
                exit={{ opacity: 0.56, transition: { duration: 1 } }}
                transition={{ duration: 0.95, ease: LUXURY_EASE }}
                className="absolute inset-0 w-full h-full object-cover object-center"
              />
            </AnimatePresence>
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0B] via-[#0A0A0B]/45 to-[#0A0A0B]/55" />

            {/* Acid-lime sweep line on every mode change */}
            <motion.div
              key={`beam-${mode}`}
              initial={{ scaleX: 0, opacity: 0.95 }}
              animate={{ scaleX: 1, opacity: 0 }}
              transition={{ duration: 0.9, ease: LUXURY_EASE }}
              style={{ transformOrigin: isRegister ? "100% 50%" : "0% 50%" }}
              className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#D6FF00] to-transparent z-20 pointer-events-none"
            />

            <div className="relative z-10 flex items-center justify-between">
              <Link to="/" className="inline-flex items-center gap-2.5 group">
                <img
                  src="/navbar-logo.png?v=d6ff00"
                  alt="STEAV"
                  className="w-7 h-7 object-contain transition-transform duration-300 group-hover:scale-105"
                />
                <span className="font-black tracking-[-0.04em] text-xl">STEAV</span>
                <span className="text-[10px] font-semibold tracking-[0.28em] text-neutral-400 uppercase">
                  PARIS
                </span>
              </Link>
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/15 backdrop-blur-md border border-white/15 text-xs font-medium text-white/90 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to store</span>
              </Link>
            </div>

            <div className="relative z-10 max-w-md space-y-6">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`copy-${mode}`}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.22, ease: LUXURY_EASE }}
                  className="space-y-4"
                >
                  <motion.div
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.4, delay: 0.08, ease: LUXURY_EASE }}
                    className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.2em] text-neutral-300 uppercase"
                  >
                    <span className="relative flex w-1.5 h-1.5">
                      <span className="absolute inset-0 rounded-full bg-[#D6FF00] animate-ping opacity-60" />
                      <span className="relative w-1.5 h-1.5 rounded-full bg-[#D6FF00]" />
                    </span>
                    {copy.badge}
                  </motion.div>

                  <RevealHeadline text={copy.title} />

                  <motion.p
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45, delay: 0.4, ease: LUXURY_EASE }}
                    className="text-sm text-neutral-300/90 leading-relaxed"
                  >
                    {copy.body}
                  </motion.p>
                </motion.div>
              </AnimatePresence>

              <div className="pt-6 border-t border-white/15 flex items-center justify-between text-[11px] text-neutral-400 tracking-wider uppercase">
                <span>AW26 Collection</span>
                <span>Paris · Phnom Penh</span>
              </div>
            </div>
          </motion.div>

          {/* ============ FORM PANEL (glides right <-> left) ============ */}
          <motion.div
            layout="position"
            transition={PANEL_SPRING}
            className={`flex flex-col justify-between min-h-screen px-6 sm:px-12 py-8 sm:py-10 bg-white will-change-transform ${
              isRegister ? "lg:order-1" : "lg:order-2"
            }`}
          >
            <div className="flex items-center justify-between lg:justify-end">
              <Link to="/" className="lg:hidden inline-flex items-center gap-2">
                <img src="/navbar-logo.png?v=d6ff00" alt="STEAV" className="w-6 h-6 object-contain" />
                <span className="font-black tracking-[-0.04em] text-lg">STEAV</span>
              </Link>
              <Link
                to="/"
                className="lg:hidden inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-black transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Store</span>
              </Link>
            </div>

            <div className="w-full max-w-[400px] mx-auto my-auto py-8">
              {/* Tab switcher */}
              <div className="flex items-center gap-8 border-b border-neutral-200 mb-8" role="tablist">
                {(["login", "register"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={mode === m}
                    onClick={() => handleSwitchMode(m)}
                    className={`relative pb-3 text-sm font-semibold transition-colors cursor-pointer ${
                      mode === m ? "text-[#0A0A0A]" : "text-neutral-400 hover:text-neutral-700"
                    }`}
                  >
                    {m === "login" ? "Sign in" : "Create account"}
                    {mode === m && (
                      <motion.div
                        layoutId="auth-tab-underline"
                        transition={SPRING_SNAPPY}
                        className="absolute bottom-[-1px] left-0 right-0 h-[2px] bg-[#0A0A0A]"
                      />
                    )}
                  </button>
                ))}
              </div>

              {isRedirectedForPurchase && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.4, ease: LUXURY_EASE }}
                  className="mb-6 p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center gap-3"
                >
                  <div className="w-8 h-8 rounded-lg bg-[#0A0A0A] text-[#D6FF00] flex items-center justify-center shrink-0">
                    <ShoppingBag className="w-4 h-4" />
                  </div>
                  <div className="text-xs min-w-0">
                    <p className="font-semibold">Your shopping bag is saved</p>
                    <p className="text-neutral-500 truncate">
                      {mode === "login"
                        ? "Sign in to return directly to checkout."
                        : "Create an account to complete your order."}
                    </p>
                  </div>
                </motion.div>
              )}

              <AnimatePresence mode="wait" custom={isRegister} initial={false}>
                {mode === "login" ? (
                  <motion.div
                    key="form-login"
                    custom={isRegister}
                    variants={formContainerVariants}
                    initial="hidden"
                    animate="show"
                    exit="exit"
                  >
                    <motion.div variants={fieldVariants} className="mb-6">
                      <h1 className="text-2xl sm:text-[28px] font-semibold tracking-[-0.025em]">
                        Welcome back
                      </h1>
                      <p className="text-sm text-neutral-500 mt-1">
                        Enter your credentials to access your account.
                      </p>
                    </motion.div>

                    <motion.div animate={shake}>
                      <form
                        onSubmit={loginForm.handleSubmit(onLoginSubmit)}
                        className="space-y-4"
                        noValidate
                      >
                        <Field label="Email address" htmlFor="login-email" error={le.email?.message}>
                          <input
                            id="login-email"
                            type="email"
                            autoComplete="email"
                            placeholder="name@example.com"
                            className={inputClass}
                            {...loginForm.register("email")}
                          />
                        </Field>

                        <motion.div variants={fieldVariants}>
                          <div className="flex items-center justify-between mb-1.5">
                            <label htmlFor="login-password" className="text-xs font-medium text-neutral-700">
                              Password
                            </label>
                            <button
                              type="button"
                              disabled={isResetting}
                              onClick={handleForgotPassword}
                              className="text-xs font-medium text-neutral-500 hover:text-[#0A0A0A] transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {isResetting ? "Sending..." : "Forgot password?"}
                            </button>
                          </div>
                          <PasswordInput
                            id="login-password"
                            autoComplete="current-password"
                            placeholder="Enter your password"
                            reg={loginForm.register("password")}
                          />
                          <AnimatePresence initial={false}>
                            {le.password && (
                              <motion.p
                                role="alert"
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: "auto" }}
                                exit={{ opacity: 0, height: 0 }}
                                className="overflow-hidden text-xs text-rose-600 pt-1.5"
                              >
                                {le.password.message}
                              </motion.p>
                            )}
                          </AnimatePresence>
                        </motion.div>

                        <AnimatePresence initial={false}>
                          {resetSent && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: "auto" }}
                              exit={{ opacity: 0, height: 0 }}
                              className="overflow-hidden"
                            >
                              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Password reset instructions sent. Check your inbox.</span>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>

                        <motion.div variants={fieldVariants} className="flex items-center pt-0.5">
                          <label
                            htmlFor="rememberMe"
                            className="inline-flex items-center gap-2 text-xs text-neutral-600 cursor-pointer select-none"
                          >
                            <input
                              id="rememberMe"
                              type="checkbox"
                              className="w-4 h-4 rounded accent-[#0A0A0A] cursor-pointer"
                              {...loginForm.register("rememberMe")}
                            />
                            <span>Keep me signed in</span>
                          </label>
                        </motion.div>

                        <SubmitButton
                          state={btnState(loginForm.formState.isSubmitting)}
                          label="Sign in"
                          loadingLabel="Signing in..."
                          successLabel="Welcome back"
                          className="mt-2"
                        />
                      </form>
                    </motion.div>

                    <motion.p variants={fieldVariants} className="text-xs text-neutral-500 text-center mt-6">
                      Don&apos;t have an account?{" "}
                      <button
                        type="button"
                        onClick={() => handleSwitchMode("register")}
                        className="font-semibold text-[#0A0A0A] hover:underline cursor-pointer"
                      >
                        Create one
                      </button>
                    </motion.p>
                  </motion.div>
                ) : (
                  <motion.div
                    key="form-register"
                    custom={isRegister}
                    variants={formContainerVariants}
                    initial="hidden"
                    animate="show"
                    exit="exit"
                  >
                    <motion.div variants={fieldVariants} className="mb-6">
                      <h1 className="text-2xl sm:text-[28px] font-semibold tracking-[-0.025em]">
                        Create your account
                      </h1>
                      <p className="text-sm text-neutral-500 mt-1">
                        Register in under a minute for faster checkout.
                      </p>
                    </motion.div>

                    <motion.div animate={shake}>
                      <form
                        onSubmit={registerForm.handleSubmit(onRegisterSubmit)}
                        className="space-y-3.5"
                        noValidate
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <Field label="Full name" htmlFor="reg-name" error={re.fullName?.message}>
                            <input
                              id="reg-name"
                              type="text"
                              autoComplete="name"
                              placeholder="Rayou Va"
                              className={inputClass}
                              {...registerForm.register("fullName")}
                            />
                          </Field>
                          <Field label="Phone" htmlFor="reg-phone" optional>
                            <input
                              id="reg-phone"
                              type="tel"
                              autoComplete="tel"
                              placeholder="096 835 0317"
                              className={inputClass}
                              {...registerForm.register("phone")}
                            />
                          </Field>
                        </div>

                        <Field label="Email address" htmlFor="reg-email" error={re.email?.message}>
                          <input
                            id="reg-email"
                            type="email"
                            autoComplete="email"
                            placeholder="name@example.com"
                            className={inputClass}
                            {...registerForm.register("email")}
                          />
                        </Field>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <Field label="Password" htmlFor="reg-password" error={re.password?.message}>
                            <PasswordInput
                              id="reg-password"
                              autoComplete="new-password"
                              placeholder="10+ characters"
                              reg={registerForm.register("password")}
                            />
                          </Field>
                          <Field
                            label="Confirm password"
                            htmlFor="reg-confirm"
                            error={re.confirmPassword?.message}
                          >
                            <PasswordInput
                              id="reg-confirm"
                              autoComplete="new-password"
                              placeholder="Repeat password"
                              reg={registerForm.register("confirmPassword")}
                            />
                          </Field>
                        </div>

                        {/* Strength meter: slides open, bars fill */}
                        <AnimatePresence initial={false}>
                          {pw.length > 0 && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: "auto" }}
                              exit={{ opacity: 0, height: 0 }}
                              transition={{ duration: 0.28, ease: LUXURY_EASE }}
                              className="overflow-hidden"
                            >
                              <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200/80 space-y-2">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="text-neutral-500 font-medium">
                                    Strength:{" "}
                                    <strong className="font-semibold text-[#0A0A0A]">
                                      {passwordChecks.label}
                                    </strong>
                                  </span>
                                  <span className="font-mono text-neutral-400">{pw.length}/10+</span>
                                </div>
                                <div className="grid grid-cols-4 gap-1.5">
                                  {[1, 2, 3, 4].map((level) => (
                                    <div key={level} className="h-1 rounded-full bg-neutral-200 overflow-hidden">
                                      <motion.div
                                        className={`h-full origin-left transition-colors duration-200 ${passwordChecks.barColor}`}
                                        initial={false}
                                        animate={{ scaleX: passwordChecks.score >= level ? 1 : 0 }}
                                        transition={{ duration: 0.3, delay: level * 0.04, ease: LUXURY_EASE }}
                                      />
                                    </div>
                                  ))}
                                </div>
                                <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5 text-[11px]">
                                  {[
                                    { ok: passwordChecks.hasLength, label: "10+ chars" },
                                    { ok: passwordChecks.hasLetter, label: "Letter" },
                                    { ok: passwordChecks.hasNumber, label: "Number" },
                                    { ok: passwordChecks.matches, label: "Match" },
                                  ].map((req) => (
                                    <motion.span
                                      key={req.label}
                                      animate={{ scale: req.ok ? [1, 1.12, 1] : 1 }}
                                      transition={{ duration: 0.25 }}
                                      className={`inline-flex items-center gap-1 transition-colors ${
                                        req.ok ? "text-emerald-600 font-medium" : "text-neutral-400"
                                      }`}
                                    >
                                      <Check className="w-3 h-3" />
                                      <span>{req.label}</span>
                                    </motion.span>
                                  ))}
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>

                        <Field label="" htmlFor="agreeTerms" error={re.agreeTerms?.message}>
                          <label
                            htmlFor="agreeTerms"
                            className="flex items-start gap-2.5 text-xs text-neutral-600 cursor-pointer select-none"
                          >
                            <input
                              id="agreeTerms"
                              type="checkbox"
                              className="w-4 h-4 rounded accent-[#0A0A0A] cursor-pointer mt-0.5 shrink-0"
                              {...registerForm.register("agreeTerms")}
                            />
                            <span className="leading-snug">
                              I agree to the{" "}
                              <Link to="/about" className="text-[#0A0A0A] font-medium underline">
                                Terms of Service
                              </Link>{" "}
                              and Privacy Policy.
                            </span>
                          </label>
                        </Field>

                        <SubmitButton
                          state={btnState(registerForm.formState.isSubmitting)}
                          label="Create account"
                          loadingLabel="Creating account..."
                          successLabel="Account created"
                          className="mt-1"
                        />
                      </form>
                    </motion.div>

                    <motion.p variants={fieldVariants} className="text-xs text-neutral-500 text-center mt-6">
                      Already have an account?{" "}
                      <button
                        type="button"
                        onClick={() => handleSwitchMode("login")}
                        className="font-semibold text-[#0A0A0A] hover:underline cursor-pointer"
                      >
                        Sign in
                      </button>
                    </motion.p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="w-full max-w-[400px] mx-auto pt-4 flex items-center justify-between text-[11px] text-neutral-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Encrypted authentication</span>
              </span>
              <Link to="/about" className="hover:text-[#0A0A0A] transition-colors">
                Privacy &amp; Terms
              </Link>
            </div>
          </motion.div>

          <ToastNotification />
        </div>
      </LayoutGroup>
    </MotionConfig>
  );
};

export default Login;
