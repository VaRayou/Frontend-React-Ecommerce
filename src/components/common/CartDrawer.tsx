import React, { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Trash2, ArrowRight, ShoppingBag, Plus, Minus, Sparkles } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useCartStore } from "../../store/useCartStore";
import { useUIStore } from "../../store/useUIStore";
import { useCurrencyStore } from "../../store/useCurrencyStore";
import { useAuthStore } from "../../store/useAuthStore";

export const CartDrawer: React.FC = () => {
  const { isCartDrawerOpen, closeCartDrawer, showToast } = useUIStore();
  const { isAuthenticated } = useAuthStore();
  const {
    items,
    updateQuantity,
    removeFromCart,
    getSubtotal,
    getShipping,
    getTotal,
    getItemCount,
    freeShippingThreshold,
    standardShippingFee,
    syncCartWithLiveStock,
  } = useCartStore();
  const { formatPrice } = useCurrencyStore();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    if (isCartDrawerOpen) {
      syncCartWithLiveStock().then((res) => {
        if (active && res && res.adjustments && res.adjustments.length > 0) {
          res.adjustments.forEach((msg) => showToast(msg, "warning"));
        }
      });
    }
    return () => {
      active = false;
    };
  }, [isCartDrawerOpen]);

  const subtotal = getSubtotal();
  const shipping = getShipping();
  const total = getTotal();
  const itemCount = getItemCount();

  const isZeroShipping = standardShippingFee === 0;
  const FREE_SHIPPING_GOAL = freeShippingThreshold || 200;
  const progress = isZeroShipping ? 100 : Math.min(100, Math.round((subtotal / FREE_SHIPPING_GOAL) * 100));
  const amountRemaining = isZeroShipping ? 0 : Math.max(0, FREE_SHIPPING_GOAL - subtotal);

  const prefetchCart = () => {
    import("../../pages/Cart/Index").catch(() => {});
  };

  const prefetchCheckout = () => {
    import("../../pages/Checkout/Index").catch(() => {});
  };

  return (
    <AnimatePresence>
      {isCartDrawerOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={closeCartDrawer}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
          />

          {/* Drawer Panel */}
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 34, stiffness: 340, mass: 0.85 }}
            className="fixed top-0 right-0 z-50 w-full max-w-[100vw] sm:max-w-md h-[100dvh] max-h-[100dvh] bg-white text-[#111111] shadow-2xl flex flex-col overscroll-contain will-change-transform"
          >
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-gray-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 sm:gap-2.5">
                <ShoppingBag className="w-5 h-5 text-[#111111]" />
                <h3 className="font-bold tracking-tight text-sm sm:text-base uppercase">
                  Shopping Bag ({itemCount})
                </h3>
              </div>
              <button
                type="button"
                onClick={closeCartDrawer}
                className="w-9 h-9 rounded-full hover:bg-gray-100 flex items-center justify-center transition-colors text-gray-500 hover:text-black cursor-pointer active:scale-90 touch-manipulation"
                aria-label="Close cart"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Free Shipping Meter */}
            <div className="px-4 sm:px-5 py-3 bg-[#F8F8F8] border-b border-gray-100 text-xs shrink-0">
              <div className="flex items-center justify-between mb-1.5 font-medium">
                <span className="flex items-center gap-1.5 text-gray-700">
                  <Sparkles className="w-3.5 h-3.5 text-[#111111]" />
                  {amountRemaining === 0 ? (
                    <strong className="text-black font-semibold">
                      You've unlocked FREE Express Shipping!
                    </strong>
                  ) : (
                    <span>
                      Add <strong className="text-black">{formatPrice(amountRemaining)}</strong> more for Free Shipping
                    </span>
                  )}
                </span>
                <span className="font-bold text-black">{progress}%</span>
              </div>
              <div className="w-full bg-gray-200 h-1.5 rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  className="bg-[#111111] h-full rounded-full"
                />
              </div>
            </div>

            {/* Cart Items List */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 sm:p-5 space-y-3 sm:space-y-4">
              {(items || []).length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12 text-gray-400">
                  <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mb-4 text-gray-400">
                    <ShoppingBag className="w-8 h-8" />
                  </div>
                  <h4 className="font-bold text-black text-lg mb-1">Your bag is empty</h4>
                  <p className="text-xs text-gray-500 max-w-xs mb-6">
                    Discover our latest runway collection and elevate your everyday wardrobe.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      closeCartDrawer();
                      navigate("/shop");
                    }}
                    className="px-6 py-3 bg-[#111111] text-white text-xs font-bold tracking-widest uppercase rounded-full hover:bg-black transition-colors cursor-pointer active:scale-95 touch-manipulation"
                  >
                    Explore Collection
                  </button>
                </div>
              ) : (
                (items || []).map((item) => (
                  <div
                    key={item.id}
                    className="flex gap-3 sm:gap-4 p-3 bg-white rounded-xl border border-gray-100 shadow-xs hover:border-gray-200 transition-colors"
                  >
                    <Link
                      to={`/shop/${item.product?.id || item.id}`}
                      onClick={closeCartDrawer}
                      className="w-16 h-22 sm:w-20 sm:h-24 rounded-lg overflow-hidden bg-gray-100 shrink-0"
                    >
                      <img
                        src={item.product?.images?.[0] || item.product?.image || "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=600&q=80"}
                        alt={item.product?.name || "Product"}
                        onError={(e) => {
                          e.currentTarget.src = "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=600&q=80";
                        }}
                        className="w-full h-full object-cover"
                      />
                    </Link>

                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-1.5 sm:gap-2">
                          <Link
                            to={`/shop/${item.product?.id || item.id}`}
                            onClick={closeCartDrawer}
                            className="font-semibold text-xs text-black hover:underline line-clamp-1"
                          >
                            {item.product?.name || "Fashion Piece"}
                          </Link>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              removeFromCart(item.id);
                            }}
                            className="text-gray-400 hover:text-red-500 transition-colors p-2 -mr-1.5 -mt-1 cursor-pointer active:scale-90 touch-manipulation"
                            title="Remove item"
                            aria-label="Remove item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mt-1 text-[11px] text-gray-500">
                          <span>Size: <strong>{item.selectedSize || "M"}</strong></span>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-gray-300"
                              style={{ backgroundColor: typeof item.selectedColor === "object" ? item.selectedColor?.hex : "#111111" }}
                            />
                            {typeof item.selectedColor === "object" && item.selectedColor?.name ? item.selectedColor.name : String(item.selectedColor || "Standard")}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between mt-2.5 sm:mt-3">
                        {/* Quantity Counter */}
                        <div className="flex items-center border border-gray-200 rounded-lg">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              updateQuantity(item.id, item.quantity - 1);
                            }}
                            className="w-7 h-7 flex items-center justify-center text-gray-600 hover:bg-gray-100 rounded-l-md transition-colors cursor-pointer active:scale-90 touch-manipulation"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-7 sm:w-8 text-center text-xs font-semibold select-none">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              updateQuantity(item.id, item.quantity + 1);
                            }}
                            className="w-7 h-7 flex items-center justify-center text-gray-600 hover:bg-gray-100 rounded-r-md transition-colors cursor-pointer active:scale-90 touch-manipulation"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span className="font-bold text-xs sm:text-sm text-black">
                          {formatPrice(Number(item.product?.price || 0) * (item.quantity || 1))}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer / Summary */}
            {(items || []).length > 0 && (
              <div className="p-4 sm:p-5 border-t border-gray-100 bg-[#F8F8F8] space-y-3 shrink-0 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-gray-600">
                    <span>Subtotal</span>
                    <span className="font-semibold text-black">{formatPrice(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>Shipping</span>
                    <span>
                      {shipping === 0 ? (
                        <span className="text-emerald-600 font-bold uppercase text-[11px]">Free</span>
                      ) : (
                        formatPrice(shipping)
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-black pt-2 border-t border-gray-200">
                    <span>Estimated Total</span>
                    <span>{formatPrice(total)}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1.5">
                  <Link
                    to="/cart"
                    onClick={closeCartDrawer}
                    onMouseEnter={prefetchCart}
                    onTouchStart={prefetchCart}
                    className="w-full py-3 text-center border border-black text-black text-xs font-bold tracking-wider uppercase rounded-xl hover:bg-gray-100 transition-colors flex items-center justify-center cursor-pointer active:scale-95 touch-manipulation"
                  >
                    View Bag
                  </Link>
                  <button
                    type="button"
                    onMouseEnter={prefetchCheckout}
                    onTouchStart={prefetchCheckout}
                    onClick={() => {
                      closeCartDrawer();
                      if (!isAuthenticated) {
                        showToast("Please sign in or create an account to checkout", "info");
                        navigate("/login", { state: { from: "/checkout" } });
                        return;
                      }
                      navigate("/checkout");
                    }}
                    className="w-full py-3 bg-[#111111] text-white text-xs font-bold tracking-wider uppercase rounded-xl hover:bg-black transition-colors flex items-center justify-center gap-1.5 group cursor-pointer active:scale-95 touch-manipulation"
                  >
                    <span>Checkout</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

