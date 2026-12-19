import React, { useState, useEffect, useMemo } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { motion, AnimatePresence, LayoutGroup, type Variants } from "framer-motion";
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

interface AuthProps {
  initialMode?: "login" | "register";
}

const SPLIT_TRANSITION = {
  duration: 0.68,
  ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
};

const formContainerVariants: Variants = {
  hidden: (isRegister: boolean) => ({
    opacity: 0,
    x: isRegister ? -22 : 22,
    filter: "blur(4px)",
  }),
  show: {
    opacity: 1,
    x: 0,
    filter: "blur(0px)",
    transition: {
      duration: 0.38,
      ease: LUXURY_EASE,
      staggerChildren: 0.045,
      delayChildren: 0.06,
    },
  },
  exit: (isRegister: boolean) => ({
    opacity: 0,
    x: isRegister ? 18 : -18,
    filter: "blur(3px)",
    transition: { duration: 0.2, ease: "easeOut" },
  }),
};

const formFieldVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.34, ease: LUXURY_EASE },
  },
};

export const Login: React.FC<AuthProps> = ({ initialMode }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { login, register: registerUser } = useAuthStore();
  const { showToast } = useUIStore();

  // Single source of truth: derive mode directly from URL so tab & route never fight
  const mode: "login" | "register" = location.pathname
    .toLowerCase()
    .includes("register")
    ? "register"
    : location.pathname.toLowerCase().includes("login")
      ? "login"
      : initialMode || "login";

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  // Redirect already-authenticated admin straight to dashboard
  useEffect(() => {
    const currentUser = useAuthStore.getState().user;
    const isAuth = useAuthStore.getState().isAuthenticated;
    if (isAuth && (currentUser?.isAdmin || currentUser?.role === "admin")) {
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
  const watchedRegisterPassword = registerForm.watch("password") || "";
  const watchedRegisterConfirm = registerForm.watch("confirmPassword") || "";

  const passwordChecks = useMemo(() => {
    const hasLength = watchedRegisterPassword.length >= 10;
    const hasLetter = /[a-zA-Z]/.test(watchedRegisterPassword);
    const hasNumber = /[0-9]/.test(watchedRegisterPassword);
    const hasSymbol = /[^A-Za-z0-9]/.test(watchedRegisterPassword);
    const matches =
      watchedRegisterConfirm.length > 0 &&
      watchedRegisterPassword === watchedRegisterConfirm;

    let score = 0;
    if (watchedRegisterPassword.length >= 6) score++;
    if (hasLength) score++;
    if (hasLetter && hasNumber) score++;
    if (hasSymbol || watchedRegisterPassword.length >= 14) score++;

    const labels = ["", "Weak", "Fair", "Good", "Strong"];
    const barColors = [
      "bg-neutral-200",
      "bg-rose-500",
      "bg-amber-500",
      "bg-emerald-500",
      "bg-neutral-900",
    ];

    return {
      hasLength,
      hasLetter,
      hasNumber,
      matches,
      score,
      label: labels[score] || "",
      barColor: barColors[score] || "bg-neutral-900",
    };
  }, [watchedRegisterPassword, watchedRegisterConfirm]);

  const handleSwitchMode = (target: "login" | "register") => {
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

  const onLoginSubmit = async (data: LoginFormData) => {
    const res = await login(data.email, data.password);
    if (!res.success) {
      showToast(res.message || "Invalid email or password", "error");
      return;
    }
    const currentUser = useAuthStore.getState().user;
    if (currentUser?.isAdmin || currentUser?.role === "admin") {
      showToast(
        `Welcome back, ${currentUser.name || data.email.split("@")[0]}`,
        "success"
      );
      const destination =
        from && from !== "/" && from.startsWith("/admin")
          ? from
          : "/admin/dashboard";
      navigate(destination, { replace: true });
      return;
    }
    showToast(`Signed in as ${data.email.split("@")[0]}`, "success");
    navigate(from, { replace: true });
  };

  const onRegisterSubmit = async (data: RegisterFormData) => {
    const res = await registerUser(
      data.fullName,
      data.email,
      data.password,
      data.phone || ""
    );
    if (!res.success) {
      showToast(res.message || "Could not create account", "error");
      return;
    }
    showToast(`Welcome to STEAV Paris, ${data.fullName}`, "success");
    navigate(from, { replace: true });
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

  const inputClass =
    "w-full h-11 px-3.5 rounded-xl bg-white border border-neutral-200 hover:border-neutral-300 focus:border-[#0A0A0A] focus:ring-4 focus:ring-black/[0.06] outline-none text-sm text-[#0A0A0A] placeholder:text-neutral-400 transition-all duration-150";

  const isRegister = mode === "register";

  return (
    <LayoutGroup>
      <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-2 bg-white text-[#0A0A0A] selection:bg-[#D6FF00] selection:text-black overflow-x-hidden">
        {/* ================================================================ */}
        {/* EDITORIAL SHOWCASE PANEL (Glides Left <-> Right on Mode Switch)  */}
        {/* ================================================================ */}
        <motion.div
          layout="position"
          transition={SPLIT_TRANSITION}
          className={`relative hidden lg:flex flex-col justify-between bg-[#0A0A0B] text-white p-12 xl:p-16 overflow-hidden will-change-transform ${
            isRegister ? "lg:order-2" : "lg:order-1"
          }`}
        >
          <AnimatePresence mode="sync">
            <motion.img
              key={mode}
              src={
                mode === "login"
                  ? "https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=1600&q=85"
                  : "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1600&q=85"
              }
              alt="STEAV Paris Editorial"
              initial={{ opacity: 0, scale: 1.09 }}
              animate={{ opacity: 0.56, scale: 1 }}
              exit={{ opacity: 0, scale: 1.04 }}
              transition={{ duration: 0.75, ease: LUXURY_EASE }}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          </AnimatePresence>
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0B] via-[#0A0A0B]/45 to-[#0A0A0B]/55" />

          {/* Subtle Acid-Lime Accent Sweep Line on Panel Transition */}
          <motion.div
            key={`beam-${mode}`}
            initial={{ scaleX: 0, opacity: 0.9 }}
            animate={{ scaleX: 1, opacity: 0 }}
            transition={{ duration: 0.8, ease: LUXURY_EASE }}
            style={{ transformOrigin: isRegister ? "100% 50%" : "0% 50%" }}
            className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#D6FF00] to-transparent z-20 pointer-events-none"
          />

          {/* Top Bar */}
          <div className="relative z-10 flex items-center justify-between">
            <Link to="/" className="inline-flex items-center gap-2.5 group">
              <img
                src="/navbar-logo.png?v=d6ff00"
                alt="STEAV"
                className="w-7 h-7 object-contain transition-transform duration-300 group-hover:scale-105"
              />
              <span className="font-black tracking-[-0.04em] text-xl text-white">
                STEAV
              </span>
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

          {/* Bottom Editorial Copy with Masked Vertical Film Reveal */}
          <div className="relative z-10 max-w-md space-y-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={`copy-${mode}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.28, ease: LUXURY_EASE }}
                className="space-y-4"
              >
                <motion.div
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.4, delay: 0.08, ease: LUXURY_EASE }}
                  className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-neutral-300"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D6FF00] shadow-[0_0_8px_#D6FF00]" />
                  <span>{mode === "login" ? "Patron Portal" : "Private Membership"}</span>
                </motion.div>

                <div className="overflow-hidden">
                  <motion.h2
                    initial={{ y: "100%", opacity: 0 }}
                    animate={{ y: "0%", opacity: 1 }}
                    transition={{ duration: 0.55, delay: 0.1, ease: LUXURY_EASE }}
                    className="text-4xl xl:text-[42px] font-semibold tracking-[-0.03em] leading-[1.08] text-white"
                  >
                    {mode === "login"
                      ? "Architectural tailoring, delivered effortlessly."
                      : "Join the house for private drops and instant checkout."}
                  </motion.h2>
                </div>

                <motion.p
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.18, ease: LUXURY_EASE }}
                  className="text-sm text-neutral-300/90 leading-relaxed"
                >
                  {mode === "login"
                    ? "Track live orders, download official tax invoices, and check out in seconds with NBC Bakong KHQR."
                    : "Create your account to save your wardrobe wishlist, track shipments in real time, and pay seamlessly in USD or KHR."}
                </motion.p>
              </motion.div>
            </AnimatePresence>

            <div className="pt-6 border-t border-white/15 flex items-center justify-between text-[11px] text-neutral-400 tracking-wider uppercase">
              <span>AW26 Collection</span>
              <span>Paris · Phnom Penh</span>
            </div>
          </div>
        </motion.div>

        {/* ================================================================ */}
        {/* AUTHENTICATION FORM PANEL (Glides Right <-> Left on Mode Switch) */}
        {/* ================================================================ */}
        <motion.div
          layout="position"
          transition={SPLIT_TRANSITION}
          className={`flex flex-col justify-between min-h-screen px-6 sm:px-12 py-8 sm:py-10 bg-white will-change-transform ${
            isRegister ? "lg:order-1" : "lg:order-2"
          }`}
        >
        {/* Mobile Top Navigation */}
        <div className="flex items-center justify-between lg:justify-end">
          <Link to="/" className="lg:hidden inline-flex items-center gap-2">
            <img
              src="/navbar-logo.png?v=d6ff00"
              alt="STEAV"
              className="w-6 h-6 object-contain"
            />
            <span className="font-black tracking-[-0.04em] text-lg text-[#0A0A0A]">
              STEAV
            </span>
          </Link>

          <Link
            to="/"
            className="lg:hidden inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-black transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Store</span>
          </Link>
        </div>

        {/* Centered Form Column */}
        <div className="w-full max-w-[400px] mx-auto my-auto py-8">
          {/* Clean Underline Tab Switcher */}
          <div className="flex items-center gap-8 border-b border-neutral-200 mb-8">
            <button
              type="button"
              onClick={() => handleSwitchMode("login")}
              className={`relative pb-3 text-sm font-semibold transition-colors cursor-pointer ${
                mode === "login"
                  ? "text-[#0A0A0A]"
                  : "text-neutral-400 hover:text-neutral-700"
              }`}
            >
              Sign in
              {mode === "login" && (
                <motion.div
                  layoutId="auth-tab-underline"
                  transition={SPRING_SNAPPY}
                  className="absolute bottom-[-1px] left-0 right-0 h-[2px] bg-[#0A0A0A]"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSwitchMode("register")}
              className={`relative pb-3 text-sm font-semibold transition-colors cursor-pointer ${
                mode === "register"
                  ? "text-[#0A0A0A]"
                  : "text-neutral-400 hover:text-neutral-700"
              }`}
            >
              Create account
              {mode === "register" && (
                <motion.div
                  layoutId="auth-tab-underline"
                  transition={SPRING_SNAPPY}
                  className="absolute bottom-[-1px] left-0 right-0 h-[2px] bg-[#0A0A0A]"
                />
              )}
            </button>
          </div>

          {/* Reserved Bag Banner when redirected from Cart/Checkout */}
          {isRedirectedForPurchase && (
            <div className="mb-6 p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#0A0A0A] text-[#D6FF00] flex items-center justify-center shrink-0">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <div className="text-xs min-w-0">
                <p className="font-semibold text-[#0A0A0A]">Your shopping bag is saved</p>
                <p className="text-neutral-500 truncate">
                  {mode === "login"
                    ? "Sign in to return directly to checkout."
                    : "Create an account to complete your order."}
                </p>
              </div>
            </div>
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
                <motion.div variants={formFieldVariants} className="mb-6">
                  <h1 className="text-2xl sm:text-[28px] font-semibold tracking-[-0.025em] text-[#0A0A0A]">
                    Welcome back
                  </h1>
                  <p className="text-sm text-neutral-500 mt-1">
                    Enter your credentials to access your account.
                  </p>
                </motion.div>

                <form
                  onSubmit={loginForm.handleSubmit(onLoginSubmit)}
                  className="space-y-4"
                  noValidate
                >
                  <motion.div variants={formFieldVariants}>
                    <label
                      htmlFor="login-email"
                      className="block text-xs font-medium text-neutral-700 mb-1.5"
                    >
                      Email address
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      {...loginForm.register("email")}
                      placeholder="name@example.com"
                      className={inputClass}
                    />
                    {loginForm.formState.errors.email && (
                      <p className="text-xs text-rose-600 mt-1.5">
                        {loginForm.formState.errors.email.message}
                      </p>
                    )}
                  </motion.div>

                  <motion.div variants={formFieldVariants}>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="login-password"
                        className="text-xs font-medium text-neutral-700"
                      >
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
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        {...loginForm.register("password")}
                        placeholder="Enter your password"
                        className={`${inputClass} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-[#0A0A0A] transition-colors cursor-pointer"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    {loginForm.formState.errors.password && (
                      <p className="text-xs text-rose-600 mt-1.5">
                        {loginForm.formState.errors.password.message}
                      </p>
                    )}
                  </motion.div>

                  {resetSent && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Password reset instructions sent. Check your inbox.</span>
                    </div>
                  )}

                  <div className="flex items-center pt-0.5">
                    <label
                      htmlFor="rememberMe"
                      className="inline-flex items-center gap-2 text-xs text-neutral-600 cursor-pointer select-none"
                    >
                      <input
                        id="rememberMe"
                        type="checkbox"
                        {...loginForm.register("rememberMe")}
                        className="w-4 h-4 rounded accent-[#0A0A0A] cursor-pointer"
                      />
                      <span>Keep me signed in</span>
                    </label>
                  </div>

                  <motion.button
                    variants={formFieldVariants}
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.985 }}
                    transition={SPRING_SNAPPY}
                    type="submit"
                    disabled={loginForm.formState.isSubmitting}
                    className="btn-shimmer w-full h-11 mt-2 rounded-xl bg-[#0A0A0A] hover:bg-neutral-800 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 group cursor-pointer disabled:opacity-60"
                  >
                    {loginForm.formState.isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Signing in...</span>
                      </>
                    ) : (
                      <>
                        <span>Sign in</span>
                        <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                      </>
                    )}
                  </motion.button>
                </form>

                <p className="text-xs text-neutral-500 text-center mt-6">
                  Don&apos;t have an account?{" "}
                  <button
                    type="button"
                    onClick={() => handleSwitchMode("register")}
                    className="font-semibold text-[#0A0A0A] hover:underline cursor-pointer"
                  >
                    Create one
                  </button>
                </p>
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
                <motion.div variants={formFieldVariants} className="mb-6">
                  <h1 className="text-2xl sm:text-[28px] font-semibold tracking-[-0.025em] text-[#0A0A0A]">
                    Create your account
                  </h1>
                  <p className="text-sm text-neutral-500 mt-1">
                    Register in under a minute for faster checkout.
                  </p>
                </motion.div>

                <form
                  onSubmit={registerForm.handleSubmit(onRegisterSubmit)}
                  className="space-y-3.5"
                  noValidate
                >
                  <motion.div variants={formFieldVariants} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="reg-name"
                        className="block text-xs font-medium text-neutral-700 mb-1.5"
                      >
                        Full name
                      </label>
                      <input
                        id="reg-name"
                        type="text"
                        autoComplete="name"
                        {...registerForm.register("fullName")}
                        placeholder="Rayou Va"
                        className={inputClass}
                      />
                      {registerForm.formState.errors.fullName && (
                        <p className="text-xs text-rose-600 mt-1">
                          {registerForm.formState.errors.fullName.message}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="reg-phone"
                        className="block text-xs font-medium text-neutral-700 mb-1.5"
                      >
                        Phone <span className="text-neutral-400 font-normal">(optional)</span>
                      </label>
                      <input
                        id="reg-phone"
                        type="tel"
                        autoComplete="tel"
                        {...registerForm.register("phone")}
                        placeholder="096 835 0317"
                        className={inputClass}
                      />
                    </div>
                  </motion.div>

                  <motion.div variants={formFieldVariants}>
                    <label
                      htmlFor="reg-email"
                      className="block text-xs font-medium text-neutral-700 mb-1.5"
                    >
                      Email address
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      autoComplete="email"
                      {...registerForm.register("email")}
                      placeholder="name@example.com"
                      className={inputClass}
                    />
                    {registerForm.formState.errors.email && (
                      <p className="text-xs text-rose-600 mt-1">
                        {registerForm.formState.errors.email.message}
                      </p>
                    )}
                  </motion.div>

                  <motion.div variants={formFieldVariants} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="reg-password"
                        className="block text-xs font-medium text-neutral-700 mb-1.5"
                      >
                        Password
                      </label>
                      <div className="relative">
                        <input
                          id="reg-password"
                          type={showPassword ? "text" : "password"}
                          autoComplete="new-password"
                          {...registerForm.register("password")}
                          placeholder="10+ characters"
                          className={`${inputClass} pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-[#0A0A0A] cursor-pointer"
                          aria-label={showPassword ? "Hide password" : "Show password"}
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      {registerForm.formState.errors.password && (
                        <p className="text-xs text-rose-600 mt-1">
                          {registerForm.formState.errors.password.message}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="reg-confirm"
                        className="block text-xs font-medium text-neutral-700 mb-1.5"
                      >
                        Confirm password
                      </label>
                      <div className="relative">
                        <input
                          id="reg-confirm"
                          type={showConfirmPassword ? "text" : "password"}
                          autoComplete="new-password"
                          {...registerForm.register("confirmPassword")}
                          placeholder="Repeat password"
                          className={`${inputClass} pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((v) => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-[#0A0A0A] cursor-pointer"
                          aria-label={
                            showConfirmPassword ? "Hide password" : "Show password"
                          }
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      {registerForm.formState.errors.confirmPassword && (
                        <p className="text-xs text-rose-600 mt-1">
                          {registerForm.formState.errors.confirmPassword.message}
                        </p>
                      )}
                    </div>
                  </motion.div>

                  {/* Clean Password Strength Indicator */}
                  {watchedRegisterPassword.length > 0 && (
                    <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200/80 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-neutral-500 font-medium">
                          Strength:{" "}
                          <strong className="text-[#0A0A0A] font-semibold">
                            {passwordChecks.label}
                          </strong>
                        </span>
                        <span className="font-mono text-neutral-400">
                          {watchedRegisterPassword.length}/10+
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[1, 2, 3, 4].map((level) => (
                          <div
                            key={level}
                            className={`h-1 rounded-full transition-colors duration-200 ${
                              passwordChecks.score >= level
                                ? passwordChecks.barColor
                                : "bg-neutral-200"
                            }`}
                          />
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5 text-[11px]">
                        {[
                          { ok: passwordChecks.hasLength, label: "10+ chars" },
                          { ok: passwordChecks.hasLetter, label: "Letter" },
                          { ok: passwordChecks.hasNumber, label: "Number" },
                          { ok: passwordChecks.matches, label: "Match" },
                        ].map((req) => (
                          <span
                            key={req.label}
                            className={`inline-flex items-center gap-1 transition-colors ${
                              req.ok ? "text-emerald-600 font-medium" : "text-neutral-400"
                            }`}
                          >
                            <Check className="w-3 h-3" />
                            <span>{req.label}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-1">
                    <label
                      htmlFor="agreeTerms"
                      className="flex items-start gap-2.5 text-xs text-neutral-600 cursor-pointer select-none"
                    >
                      <input
                        id="agreeTerms"
                        type="checkbox"
                        {...registerForm.register("agreeTerms")}
                        className="w-4 h-4 rounded accent-[#0A0A0A] cursor-pointer mt-0.5 shrink-0"
                      />
                      <span className="leading-snug">
                        I agree to the{" "}
                        <Link to="/about" className="text-[#0A0A0A] font-medium underline">
                          Terms of Service
                        </Link>{" "}
                        and Privacy Policy.
                      </span>
                    </label>
                    {registerForm.formState.errors.agreeTerms && (
                      <p className="text-xs text-rose-600 mt-1">
                        {registerForm.formState.errors.agreeTerms.message}
                      </p>
                    )}
                  </div>

                  <motion.button
                    variants={formFieldVariants}
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.985 }}
                    transition={SPRING_SNAPPY}
                    type="submit"
                    disabled={registerForm.formState.isSubmitting}
                    className="btn-shimmer w-full h-11 mt-1 rounded-xl bg-[#0A0A0A] hover:bg-neutral-800 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 group cursor-pointer disabled:opacity-60"
                  >
                    {registerForm.formState.isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Creating account...</span>
                      </>
                    ) : (
                      <>
                        <span>Create account</span>
                        <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                      </>
                    )}
                  </motion.button>
                </form>

                <p className="text-xs text-neutral-500 text-center mt-6">
                  Already have an account?{" "}
                  <button
                    type="button"
                    onClick={() => handleSwitchMode("login")}
                    className="font-semibold text-[#0A0A0A] hover:underline cursor-pointer"
                  >
                    Sign in
                  </button>
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Minimal Security Footer */}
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
  );
};

export default Login;
