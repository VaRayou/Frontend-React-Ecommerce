import React, { useState, useEffect, useMemo } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  motion,
  AnimatePresence,
  useMotionValue,
  useSpring,
  useMotionTemplate,
  type Variants,
} from "framer-motion";
import {
  ArrowRight,
  Lock,
  Mail,
  User,
  Phone,
  Eye,
  EyeOff,
  ShieldCheck,
  CheckCircle2,
  ArrowLeft,
  ShoppingBag,
  Star,
  Zap,
  Check,
  Crown,
  Sparkles,
  Loader2,
} from "lucide-react";
import { useAuthStore } from "../../store/useAuthStore";
import { useUIStore } from "../../store/useUIStore";
import { LUXURY_EASE, SPRING_SNAPPY } from "../../utils/motionConfig";

// 1. Zod Validation Schemas
const loginSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  rememberMe: z.boolean().optional(),
});

const registerSchema = z
  .object({
    fullName: z.string().min(3, "Full name must be at least 3 characters"),
    email: z.string().email("Please enter a valid email address"),
    phone: z.string().optional(),
    password: z
      .string()
      .min(10, "Password must be at least 10 characters")
      .regex(/[a-zA-Z]/, "Password must contain at least one letter")
      .regex(/[0-9]/, "Password must contain at least one number"),
    confirmPassword: z.string().min(10, "Please confirm your password"),
    agreeTerms: z
      .boolean()
      .refine((val) => val === true, "You must agree to the Terms of Service"),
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

// Directional slide + subtle blur variants for buttery mode switching
const panelVariants: Variants = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction > 0 ? 22 : -22,
    filter: "blur(4px)",
  }),
  center: {
    opacity: 1,
    x: 0,
    filter: "blur(0px)",
    transition: {
      duration: 0.34,
      ease: LUXURY_EASE,
      staggerChildren: 0.045,
      delayChildren: 0.03,
    },
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction > 0 ? -18 : 18,
    filter: "blur(3px)",
    transition: { duration: 0.18, ease: "easeOut" },
  }),
};

const fieldVariants: Variants = {
  enter: { opacity: 0, y: 12 },
  center: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.32, ease: LUXURY_EASE },
  },
};

export const Login: React.FC<AuthProps> = ({ initialMode }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { login, register: registerUser } = useAuthStore();
  const { showToast } = useUIStore();

  const currentPath = location.pathname.toLowerCase();
  const defaultMode =
    initialMode || (currentPath.includes("register") ? "register" : "login");

  const [mode, setMode] = useState<"login" | "register">(defaultMode);
  const [direction, setDirection] = useState<number>(1);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  // Interactive cursor spotlight on the obsidian editorial panel
  const mouseX = useMotionValue(180);
  const mouseY = useMotionValue(220);
  const smoothX = useSpring(mouseX, { stiffness: 180, damping: 28 });
  const smoothY = useSpring(mouseY, { stiffness: 180, damping: 28 });
  const spotlightBg = useMotionTemplate`radial-gradient(380px circle at ${smoothX}px ${smoothY}px, rgba(214, 255, 0, 0.14), transparent 75%)`;

  const handleShowcaseMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  // Sync mode if URL changes externally
  useEffect(() => {
    const isReg = location.pathname.toLowerCase().includes("register");
    const targetMode = isReg ? "register" : "login";
    if (targetMode !== mode) {
      setDirection(targetMode === "register" ? 1 : -1);
      setMode(targetMode);
    }
  }, [location.pathname, mode]);

  useEffect(() => {
    const onPopState = () => {
      const isReg = window.location.pathname.toLowerCase().includes("register");
      setMode(isReg ? "register" : "login");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Redirect authenticated admin straight to dashboard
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
    defaultValues: { email: "", password: "", rememberMe: false },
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

  // Live password checks aligned 1:1 with registerSchema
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

    const labels = ["Enter 10+ chars", "Weak", "Fair", "Strong", "Vault-Grade"];
    const colors = [
      "bg-gray-200",
      "bg-rose-500",
      "bg-amber-500",
      "bg-emerald-500",
      "bg-[#D6FF00]",
    ];

    return {
      hasLength,
      hasLetter,
      hasNumber,
      matches,
      score,
      label: labels[score] || "Strong",
      color: colors[score] || "bg-emerald-500",
    };
  }, [watchedRegisterPassword, watchedRegisterConfirm]);

  const handleSwitchMode = (target: "login" | "register") => {
    if (target === mode) return;
    setDirection(target === "register" ? 1 : -1);

    if (target === "register") {
      const loginEmail = loginForm.getValues("email");
      if (loginEmail && !registerForm.getValues("email")) {
        registerForm.setValue("email", loginEmail, { shouldValidate: true });
      }
    } else {
      const regEmail = registerForm.getValues("email");
      if (regEmail && !loginForm.getValues("email")) {
        loginForm.setValue("email", regEmail, { shouldValidate: true });
      }
    }

    setMode(target);

    try {
      window.history.replaceState(
        window.history.state,
        "",
        target === "register" ? "/register" : "/login"
      );
    } catch {
      navigate(target === "register" ? "/register" : "/login", { replace: true });
    }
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
        `Welcome to Studio Controller, ${currentUser.name || data.email.split("@")[0]}!`,
        "success"
      );
      const destination =
        from && from !== "/" && from.startsWith("/admin")
          ? from
          : "/admin/dashboard";
      navigate(destination, { replace: true });
      return;
    }
    showToast(`Welcome back to STEAV Paris, ${data.email.split("@")[0]}!`, "success");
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
    showToast(`Welcome to the House of STEAV Paris, ${data.fullName}!`, "success");
    navigate(from, { replace: true });
  };

  const handleForgotPassword = () => {
    setResetSent(true);
    showToast(
      watchedEmail && watchedEmail.includes("@")
        ? `Security reset instructions sent to ${watchedEmail}`
        : "Please enter your email above to receive a reset link.",
      "info"
    );
    setTimeout(() => setResetSent(false), 6000);
  };

  const inputBaseClass =
    "w-full pl-10 pr-4 py-3 rounded-2xl bg-[#F8F8F7] hover:bg-[#F2F2F0] focus:bg-white border border-gray-200/90 focus:border-[#111111] focus:ring-4 focus:ring-black/[0.06] outline-none font-semibold text-xs text-black transition-all duration-200 placeholder:text-gray-400";

  return (
    <div className="min-h-[88vh] flex items-center justify-center py-8 sm:py-14 px-4 sm:px-6 lg:px-8 relative overflow-hidden bg-[#F4F4F1] bg-editorial-grid">
      {/* Ambient Atmospheric Glow Orbs */}
      <motion.div
        animate={{
          scale: [1, 1.14, 1],
          opacity: [0.22, 0.34, 0.22],
          x: [0, 24, 0],
          y: [0, -18, 0],
        }}
        transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -top-28 -left-24 w-[34rem] h-[34rem] rounded-full bg-[#D6FF00]/25 blur-[120px]"
      />
      <motion.div
        animate={{
          scale: [1, 1.18, 1],
          opacity: [0.1, 0.18, 0.1],
          x: [0, -24, 0],
          y: [0, 22, 0],
        }}
        transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -bottom-28 -right-24 w-[36rem] h-[36rem] rounded-full bg-[#111111]/15 blur-[130px]"
      />

      {/* Main Unified Editorial Auth Card */}
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.48, ease: LUXURY_EASE }}
        className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 rounded-[32px] overflow-hidden bg-white border border-black/[0.08] shadow-[0_32px_90px_-24px_rgba(0,0,0,0.16)] relative z-10"
      >
        {/* ========================================================= */}
        {/* Left Column (5 Cols): Interactive Obsidian Runway Panel   */}
        {/* ========================================================= */}
        <div
          onMouseMove={handleShowcaseMouseMove}
          className="relative hidden lg:flex lg:col-span-5 bg-[#09090B] text-white p-10 flex-col justify-between overflow-hidden select-none"
        >
          {/* Runway Editorial Backdrop */}
          <motion.img
            src="https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1400&q=85"
            alt="STEAV Paris Autumn Runway"
            animate={{ scale: [1, 1.05, 1] }}
            transition={{ duration: 24, repeat: Infinity, ease: "easeInOut" }}
            className="absolute inset-0 w-full h-full object-cover opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/75 to-[#09090B]/40" />

          {/* Cursor-Tracking Radial Spotlight */}
          <motion.div
            style={{ background: spotlightBg }}
            className="pointer-events-none absolute inset-0 z-[1]"
          />

          {/* Top Brand Bar */}
          <div className="relative z-10 flex items-center justify-between">
            <Link to="/" className="inline-flex items-center gap-2.5 group/logo">
              <img
                src="/navbar-logo.png?v=d6ff00"
                alt="STEAV"
                className="w-8 h-8 object-contain shrink-0 group-hover/logo:scale-110 transition-transform duration-300 drop-shadow-[0_0_10px_rgba(214,255,0,0.45)]"
              />
              <span className="font-black tracking-[-0.05em] text-2xl text-white">
                STEAV
              </span>
              <span className="text-[10px] font-black tracking-[0.28em] text-neutral-400 uppercase">
                PARIS
              </span>
            </Link>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.08] backdrop-blur-md border border-white/15 text-[10px] font-black uppercase tracking-wider text-[#D6FF00]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D6FF00] animate-pulse" />
              <span>AW26 SALON</span>
            </span>
          </div>

          {/* Center Dynamic Editorial Statement */}
          <div className="relative z-10 my-auto py-8 space-y-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={`hero-${mode}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3, ease: LUXURY_EASE }}
                className="space-y-3.5"
              >
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D6FF00] text-black text-[10px] font-black uppercase tracking-widest shadow-[0_0_20px_rgba(214,255,0,0.25)]">
                  {mode === "login" ? (
                    <>
                      <Crown className="w-3 h-3" />
                      <span>Private Patron Access</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3 h-3" />
                      <span>New Member Privileges</span>
                    </>
                  )}
                </div>

                <h2 className="text-3xl xl:text-4xl font-black uppercase tracking-tight leading-[1.03] text-white">
                  {mode === "login" ? (
                    <>
                      Haute Couture.
                      <br />
                      <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-neutral-200 to-[#D6FF00]">
                        Modern Luxury.
                      </span>
                    </>
                  ) : (
                    <>
                      Join The House.
                      <br />
                      <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-neutral-200 to-[#D6FF00]">
                        Own The Runway.
                      </span>
                    </>
                  )}
                </h2>

                <p className="text-xs text-neutral-300/90 font-normal leading-relaxed max-w-sm">
                  {mode === "login"
                    ? "Sign in to manage your bespoke orders, live 5-stage courier tracking, and official digital invoices."
                    : "Unlock instant 1-tap NBC Bakong KHQR settlement, private capsule drops, and white-glove dispatch."}
                </p>
              </motion.div>
            </AnimatePresence>

            {/* Glassmorphism Privilege Cards */}
            <div className="space-y-2.5 pt-1">
              <motion.div
                whileHover={{ x: 4 }}
                transition={SPRING_SNAPPY}
                className="p-3.5 rounded-2xl bg-white/[0.06] backdrop-blur-md border border-white/10 hover:border-[#D6FF00]/40 flex items-center gap-3.5 transition-colors"
              >
                <div className="w-9 h-9 rounded-xl bg-[#D6FF00] text-black flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(214,255,0,0.25)]">
                  <Zap className="w-4 h-4 stroke-[2.5]" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Instant NBC Bakong KHQR</h4>
                  <p className="text-[11px] text-neutral-400">
                    Dual USD &amp; KHR checkout with automated digital voucher
                  </p>
                </div>
              </motion.div>

              <motion.div
                whileHover={{ x: 4 }}
                transition={SPRING_SNAPPY}
                className="p-3.5 rounded-2xl bg-white/[0.06] backdrop-blur-md border border-white/10 hover:border-white/25 flex items-center gap-3.5 transition-colors"
              >
                <div className="w-9 h-9 rounded-xl bg-white/10 text-[#D6FF00] border border-white/10 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Vault-Grade Account Security</h4>
                  <p className="text-[11px] text-neutral-400">
                    Protected sessions, live order tracking &amp; verified receipts
                  </p>
                </div>
              </motion.div>
            </div>
          </div>

          {/* Bottom Social Proof & Location Stamp */}
          <div className="relative z-10 pt-5 border-t border-white/10 flex items-center justify-between text-xs text-neutral-400">
            <div className="flex items-center gap-2">
              <div className="flex text-[#D6FF00]">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="w-3.5 h-3.5 fill-[#D6FF00] stroke-[#D6FF00]" />
                ))}
              </div>
              <span className="font-extrabold text-white text-[11px]">4.98 / 5.0</span>
              <span className="text-[10px] text-neutral-400 uppercase tracking-wider hidden xl:inline">
                • Verified Patrons
              </span>
            </div>
            <span className="text-[10px] font-mono tracking-widest text-neutral-400 uppercase">
              Paris • Phnom Penh
            </span>
          </div>
        </div>

        {/* ========================================================= */}
        {/* Right Column (7 Cols): High-Contrast Editorial Auth Form  */}
        {/* ========================================================= */}
        <div className="lg:col-span-7 p-6 sm:p-10 md:p-12 flex flex-col justify-between bg-white relative">
          <div className="space-y-6">
            {/* Top Navigation Row: Magnetic Switcher & Return Link */}
            <div className="flex items-center justify-between gap-3 flex-wrap border-b border-gray-100 pb-5">
              {/* Mobile Brand Header */}
              <div className="lg:hidden flex items-center gap-2">
                <img
                  src="/navbar-logo.png?v=d6ff00"
                  alt="STEAV Logo"
                  className="w-6 h-6 object-contain"
                />
                <span className="font-black text-lg tracking-tight text-black">STEAV</span>
                <span className="text-[9px] font-black tracking-[0.22em] uppercase px-2 py-0.5 rounded-full bg-black text-[#D6FF00]">
                  AW26
                </span>
              </div>

              {/* Magnetic Sliding Segmented Switcher */}
              <div className="p-1 rounded-2xl bg-[#F3F3F1] border border-gray-200/80 inline-flex items-center relative w-full sm:w-64">
                <button
                  type="button"
                  onClick={() => handleSwitchMode("login")}
                  className={`relative flex-1 py-2 text-center text-xs font-black uppercase tracking-wider z-10 transition-colors duration-200 cursor-pointer ${
                    mode === "login" ? "text-[#D6FF00]" : "text-gray-500 hover:text-black"
                  }`}
                >
                  {mode === "login" && (
                    <motion.div
                      layoutId="auth-active-tab-pill"
                      className="absolute inset-0 bg-[#111111] rounded-xl shadow-sm -z-10"
                      transition={SPRING_SNAPPY}
                    />
                  )}
                  <span>Sign In</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSwitchMode("register")}
                  className={`relative flex-1 py-2 text-center text-xs font-black uppercase tracking-wider z-10 transition-colors duration-200 cursor-pointer ${
                    mode === "register" ? "text-[#D6FF00]" : "text-gray-500 hover:text-black"
                  }`}
                >
                  {mode === "register" && (
                    <motion.div
                      layoutId="auth-active-tab-pill"
                      className="absolute inset-0 bg-[#111111] rounded-xl shadow-sm -z-10"
                      transition={SPRING_SNAPPY}
                    />
                  )}
                  <span>Register</span>
                </button>
              </div>

              {/* Boutique Return Link */}
              <Link
                to="/"
                className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold text-gray-400 hover:text-black transition-colors group"
              >
                <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
                <span>Return to Shop</span>
              </Link>
            </div>

            {/* Context-Aware Reserved Shopping Bag Notice */}
            {isRedirectedForPurchase && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, ease: LUXURY_EASE }}
                className="p-3.5 rounded-2xl bg-[#111111] text-white flex items-center gap-3 shadow-sm border border-neutral-800"
              >
                <div className="w-8 h-8 rounded-xl bg-[#D6FF00] text-black flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-4 h-4" />
                </div>
                <div className="text-xs min-w-0">
                  <strong className="font-bold text-[#D6FF00] block text-xs">
                    Your Shopping Bag is Reserved
                  </strong>
                  <span className="text-gray-300 text-[11px] truncate block">
                    {mode === "login"
                      ? "Sign in to seamlessly return and complete your order."
                      : "Create your account to unlock instant member checkout."}
                  </span>
                </div>
              </motion.div>
            )}

            {/* Dynamic Form with Directional Slide + Blur Transition */}
            <AnimatePresence mode="wait" custom={direction} initial={false}>
              {mode === "login" ? (
                <motion.div
                  key="view-login"
                  custom={direction}
                  variants={panelVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  className="space-y-5"
                >
                  <motion.div variants={fieldVariants} className="space-y-1">
                    <span className="text-[10px] font-mono font-bold tracking-[0.24em] uppercase text-gray-400">
                      STEAV CLIENT PORTAL
                    </span>
                    <h1 className="text-2xl sm:text-3xl font-black text-black uppercase tracking-tight">
                      Welcome Back
                    </h1>
                    <p className="text-xs text-gray-500 font-normal">
                      Enter your patron credentials to access orders, invoices, and lookbooks.
                    </p>
                  </motion.div>

                  <form
                    onSubmit={loginForm.handleSubmit(onLoginSubmit)}
                    className="space-y-4 pt-1"
                  >
                    {/* Email Input */}
                    <motion.div variants={fieldVariants}>
                      <label className="block text-[11px] font-black uppercase tracking-wider text-black mb-1.5">
                        Email Address
                      </label>
                      <div className="relative group">
                        <Mail className="w-4 h-4 text-gray-400 group-focus-within:text-black absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none" />
                        <input
                          type="email"
                          autoComplete="email"
                          {...loginForm.register("email")}
                          placeholder="patron@steav.com"
                          className={inputBaseClass}
                        />
                      </div>
                      {loginForm.formState.errors.email && (
                        <motion.p
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="text-[11px] text-rose-600 mt-1 font-semibold flex items-center gap-1"
                        >
                          <span>•</span>
                          <span>{loginForm.formState.errors.email.message}</span>
                        </motion.p>
                      )}
                    </motion.div>

                    {/* Password Input */}
                    <motion.div variants={fieldVariants}>
                      <div className="flex justify-between items-center mb-1.5">
                        <label className="text-[11px] font-black uppercase tracking-wider text-black">
                          Security Password
                        </label>
                        <button
                          type="button"
                          onClick={handleForgotPassword}
                          className="text-[11px] text-gray-500 hover:text-black font-semibold underline underline-offset-2 transition-colors cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative group">
                        <Lock className="w-4 h-4 text-gray-400 group-focus-within:text-black absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none" />
                        <input
                          type={showPassword ? "text" : "password"}
                          autoComplete="current-password"
                          {...loginForm.register("password")}
                          placeholder="••••••••••••"
                          className={`${inputBaseClass} pr-11`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-black transition-colors cursor-pointer"
                          aria-label={showPassword ? "Hide password" : "Show password"}
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {loginForm.formState.errors.password && (
                        <motion.p
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="text-[11px] text-rose-600 mt-1 font-semibold flex items-center gap-1"
                        >
                          <span>•</span>
                          <span>{loginForm.formState.errors.password.message}</span>
                        </motion.p>
                      )}
                    </motion.div>

                    {/* Reset Password Sent Notice */}
                    <AnimatePresence>
                      {resetSent && (
                        <motion.div
                          initial={{ opacity: 0, height: 0, y: -4 }}
                          animate={{ opacity: 1, height: "auto", y: 0 }}
                          exit={{ opacity: 0, height: 0 }}
                          className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2 overflow-hidden"
                        >
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>Recovery link sent to your email. Check your inbox.</span>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Remember Device */}
                    <motion.div
                      variants={fieldVariants}
                      className="flex items-center justify-between pt-0.5"
                    >
                      <label
                        htmlFor="rememberMe"
                        className="flex items-center gap-2.5 text-xs text-gray-600 font-medium cursor-pointer select-none"
                      >
                        <input
                          type="checkbox"
                          id="rememberMe"
                          {...loginForm.register("rememberMe")}
                          className="w-4 h-4 accent-black rounded cursor-pointer"
                        />
                        <span>Remember this device for 30 days</span>
                      </label>
                    </motion.div>

                    {/* Shimmer Submit CTA */}
                    <motion.div variants={fieldVariants} className="pt-1">
                      <motion.button
                        whileHover={{ scale: 1.01 }}
                        whileTap={{ scale: 0.985 }}
                        transition={SPRING_SNAPPY}
                        type="submit"
                        disabled={loginForm.formState.isSubmitting}
                        className="btn-shimmer w-full py-3.5 px-6 rounded-2xl bg-[#111111] hover:bg-black text-[#D6FF00] font-black text-xs uppercase tracking-widest shadow-[0_12px_28px_-10px_rgba(0,0,0,0.45)] hover:shadow-[0_18px_36px_-10px_rgba(0,0,0,0.55)] flex items-center justify-center gap-2 group cursor-pointer disabled:opacity-60"
                      >
                        {loginForm.formState.isSubmitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Authenticating...</span>
                          </>
                        ) : (
                          <>
                            <span>Sign In to STEAV</span>
                            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                          </>
                        )}
                      </motion.button>
                    </motion.div>
                  </form>
                </motion.div>
              ) : (
                <motion.div
                  key="view-register"
                  custom={direction}
                  variants={panelVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  className="space-y-4"
                >
                  <motion.div variants={fieldVariants} className="space-y-1">
                    <span className="text-[10px] font-mono font-bold tracking-[0.24em] uppercase text-gray-400">
                      NEW PATRON REGISTRY
                    </span>
                    <h1 className="text-2xl sm:text-3xl font-black text-black uppercase tracking-tight">
                      Create Your Account
                    </h1>
                    <p className="text-xs text-gray-500 font-normal">
                      Join our private circle for instant checkout and personalized wardrobe service.
                    </p>
                  </motion.div>

                  <form
                    onSubmit={registerForm.handleSubmit(onRegisterSubmit)}
                    className="space-y-3 pt-1"
                  >
                    {/* Full Name & Phone */}
                    <motion.div
                      variants={fieldVariants}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                    >
                      <div>
                        <label className="block text-[11px] font-black uppercase tracking-wider text-black mb-1.5">
                          Full Name *
                        </label>
                        <div className="relative group">
                          <User className="w-4 h-4 text-gray-400 group-focus-within:text-black absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none" />
                          <input
                            type="text"
                            autoComplete="name"
                            {...registerForm.register("fullName")}
                            placeholder="e.g. Rayou Va"
                            className={`${inputBaseClass} py-2.5`}
                          />
                        </div>
                        {registerForm.formState.errors.fullName && (
                          <p className="text-[11px] text-rose-600 mt-1 font-semibold flex items-center gap-1">
                            <span>•</span>
                            <span>{registerForm.formState.errors.fullName.message}</span>
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] font-black uppercase tracking-wider text-black mb-1.5">
                          Phone Number{" "}
                          <span className="text-gray-400 font-normal">(Optional)</span>
                        </label>
                        <div className="relative group">
                          <Phone className="w-4 h-4 text-gray-400 group-focus-within:text-black absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none" />
                          <input
                            type="tel"
                            autoComplete="tel"
                            {...registerForm.register("phone")}
                            placeholder="e.g. 096 835 0317"
                            className={`${inputBaseClass} py-2.5`}
                          />
                        </div>
                      </div>
                    </motion.div>

                    {/* Email Input */}
                    <motion.div variants={fieldVariants}>
                      <label className="block text-[11px] font-black uppercase tracking-wider text-black mb-1.5">
                        Email Address *
                      </label>
                      <div className="relative group">
                        <Mail className="w-4 h-4 text-gray-400 group-focus-within:text-black absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none" />
                        <input
                          type="email"
                          autoComplete="email"
                          {...registerForm.register("email")}
                          placeholder="name@steav.com"
                          className={`${inputBaseClass} py-2.5`}
                        />
                      </div>
                      {registerForm.formState.errors.email && (
                        <p className="text-[11px] text-rose-600 mt-1 font-semibold flex items-center gap-1">
                          <span>•</span>
                          <span>{registerForm.formState.errors.email.message}</span>
                        </p>
                      )}
                    </motion.div>

                    {/* Password & Confirm */}
                    <motion.div
                      variants={fieldVariants}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                    >
                      <div>
                        <label className="block text-[11px] font-black uppercase tracking-wider text-black mb-1.5">
                          Security Password *
                        </label>
                        <div className="relative group">
                          <Lock className="w-4 h-4 text-gray-400 group-focus-within:text-black absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none" />
                          <input
                            type={showPassword ? "text" : "password"}
                            autoComplete="new-password"
                            {...registerForm.register("password")}
                            placeholder="Min. 10 chars (letter + number)"
                            className={`${inputBaseClass} py-2.5 pr-10`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-black transition-colors cursor-pointer"
                            aria-label={showPassword ? "Hide password" : "Show password"}
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                        {registerForm.formState.errors.password && (
                          <p className="text-[11px] text-rose-600 mt-1 font-semibold flex items-center gap-1">
                            <span>•</span>
                            <span>{registerForm.formState.errors.password.message}</span>
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] font-black uppercase tracking-wider text-black mb-1.5">
                          Confirm Password *
                        </label>
                        <div className="relative group">
                          <Lock className="w-4 h-4 text-gray-400 group-focus-within:text-black absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none" />
                          <input
                            type={showConfirmPassword ? "text" : "password"}
                            autoComplete="new-password"
                            {...registerForm.register("confirmPassword")}
                            placeholder="Repeat password"
                            className={`${inputBaseClass} py-2.5 pr-10`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-black transition-colors cursor-pointer"
                            aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                          >
                            {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                        {registerForm.formState.errors.confirmPassword && (
                          <p className="text-[11px] text-rose-600 mt-1 font-semibold flex items-center gap-1">
                            <span>•</span>
                            <span>{registerForm.formState.errors.confirmPassword.message}</span>
                          </p>
                        )}
                      </div>
                    </motion.div>

                    {/* Animated Laser Strength Meter + Live Requirement Chips */}
                    <AnimatePresence>
                      {watchedRegisterPassword.length > 0 && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.25, ease: LUXURY_EASE }}
                          className="p-3 rounded-2xl bg-[#F8F8F7] border border-gray-200/80 space-y-2.5 overflow-hidden"
                        >
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-extrabold text-gray-600 uppercase tracking-wider">
                              Password Strength:{" "}
                              <strong className="text-black font-black">
                                {passwordChecks.label}
                              </strong>
                            </span>
                            <span className="font-mono text-[10px] text-gray-400">
                              {watchedRegisterPassword.length}/10+
                            </span>
                          </div>

                          <div className="grid grid-cols-4 gap-1.5">
                            {[1, 2, 3, 4].map((level) => (
                              <div
                                key={level}
                                className={`h-1.5 rounded-full transition-all duration-300 ${
                                  passwordChecks.score >= level
                                    ? passwordChecks.color
                                    : "bg-gray-200"
                                } ${
                                  passwordChecks.score >= 4 && level === 4
                                    ? "shadow-[0_0_8px_#D6FF00]"
                                    : ""
                                }`}
                              />
                            ))}
                          </div>

                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {[
                              { ok: passwordChecks.hasLength, label: "10+ chars" },
                              { ok: passwordChecks.hasLetter, label: "Letter" },
                              { ok: passwordChecks.hasNumber, label: "Number" },
                              { ok: passwordChecks.matches, label: "Match" },
                            ].map((req) => (
                              <span
                                key={req.label}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold transition-colors ${
                                  req.ok
                                    ? "bg-[#111111] text-[#D6FF00]"
                                    : "bg-gray-200/70 text-gray-500"
                                }`}
                              >
                                {req.ok && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                                <span>{req.label}</span>
                              </span>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Terms Agreement */}
                    <motion.div variants={fieldVariants} className="pt-1">
                      <label
                        htmlFor="agreeTerms"
                        className="flex items-start gap-2.5 text-xs text-gray-600 font-medium cursor-pointer select-none"
                      >
                        <input
                          type="checkbox"
                          id="agreeTerms"
                          {...registerForm.register("agreeTerms")}
                          className="w-4 h-4 accent-black rounded cursor-pointer mt-0.5 shrink-0"
                        />
                        <span className="text-[11px] leading-snug">
                          I agree to the{" "}
                          <Link to="/about" className="underline font-black text-black">
                            Terms of Service
                          </Link>{" "}
                          and Privacy Protocol.
                        </span>
                      </label>
                      {registerForm.formState.errors.agreeTerms && (
                        <p className="text-[11px] text-rose-600 mt-1 font-semibold flex items-center gap-1">
                          <span>•</span>
                          <span>{registerForm.formState.errors.agreeTerms.message}</span>
                        </p>
                      )}
                    </motion.div>

                    {/* Shimmer Submit CTA */}
                    <motion.div variants={fieldVariants} className="pt-1">
                      <motion.button
                        whileHover={{ scale: 1.01 }}
                        whileTap={{ scale: 0.985 }}
                        transition={SPRING_SNAPPY}
                        type="submit"
                        disabled={registerForm.formState.isSubmitting}
                        className="btn-shimmer w-full py-3.5 px-6 rounded-2xl bg-[#111111] hover:bg-black text-[#D6FF00] font-black text-xs uppercase tracking-widest shadow-[0_12px_28px_-10px_rgba(0,0,0,0.45)] hover:shadow-[0_18px_36px_-10px_rgba(0,0,0,0.55)] flex items-center justify-center gap-2 group cursor-pointer disabled:opacity-60"
                      >
                        {registerForm.formState.isSubmitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Creating Account...</span>
                          </>
                        ) : (
                          <>
                            <span>Create STEAV Account</span>
                            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                          </>
                        )}
                      </motion.button>
                    </motion.div>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Bottom Navigation Footer */}
          <div className="pt-6 mt-6 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500">
            <div>
              {mode === "login" ? (
                <span>
                  New to the House of STEAV?{" "}
                  <button
                    type="button"
                    onClick={() => handleSwitchMode("register")}
                    className="font-black text-black hover:underline uppercase tracking-wider ml-1 cursor-pointer"
                  >
                    Create Account &rarr;
                  </button>
                </span>
              ) : (
                <span>
                  Already a STEAV patron?{" "}
                  <button
                    type="button"
                    onClick={() => handleSwitchMode("login")}
                    className="font-black text-black hover:underline uppercase tracking-wider ml-1 cursor-pointer"
                  >
                    Sign In &rarr;
                  </button>
                </span>
              )}
            </div>

            <Link
              to="/about"
              className="text-[11px] text-gray-400 hover:text-black font-semibold transition-colors"
            >
              Privacy &amp; Terms
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default Login;
