import type { Transition, Variants } from "framer-motion";

// Shared Editorial Luxury Easing & Spring Presets
export const LUXURY_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const LUXURY_TRANSITION: Transition = {
  duration: 0.34,
  ease: LUXURY_EASE,
};

export const SPRING_SNAPPY: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 32,
  mass: 0.8,
};

export const SPRING_DRAWER: Transition = {
  type: "spring",
  stiffness: 340,
  damping: 34,
  mass: 0.85,
};

export const PAGE_VARIANTS: Variants = {
  initial: { opacity: 0, y: 10 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: LUXURY_EASE },
  },
};

export const STAGGER_CONTAINER: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.045, delayChildren: 0.03 },
  },
};

export const STAGGER_ITEM: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.32, ease: LUXURY_EASE },
  },
};
