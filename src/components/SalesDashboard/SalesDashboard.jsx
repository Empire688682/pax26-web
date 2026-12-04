﻿"use client"

import React, { useState, useEffect } from "react";
import axios from "axios";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { useGlobalContext } from "../Context";
import {
  TrendingUp, ShoppingBag, DollarSign, Calendar,
  ArrowUpRight, Download, Users, RefreshCw, BarChart2,
  Lock, AlertCircle, Percent, Receipt, CheckCircle, XCircle, ExternalLink,
  ChevronRight, Clock, FileText, Package, Sparkles, Crown, Shield
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer
} from "recharts";
import "react-toastify/dist/ReactToastify.css";

const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=Syne:wght@600;700;800&display=swap');

  .sd-root { font-family: 'Syne', sans-serif; }
  .sd-mono { font-family: 'DM Mono', monospace; }
  
  .sd-card { transition: all 0.2s ease-in-out; }
  .sd-card:hover { transform: translateY(-2px); }
  
  .sd-spin { animation: sd-spin 1s linear infinite; }
  @keyframes sd-spin { to { transform: rotate(360deg); } }
  
  .locked-overlay {
    backdrop-filter: blur(8px);
    background: rgba(15, 23, 42, 0.78);
  }

  .sd-table-row {
    transition: background-color 0.15s ease-in-out;
  }
  .sd-table-row:hover {
    background-color: var(--sd-row-hover);
  }

  .custom-scrollbar::-webkit-scrollbar {
    height: 6px;
  }
  .custom-scrollbar::-webkit-scrollbar-track {
    background: transparent;
  }
  .custom-scrollbar::-webkit-scrollbar-thumb {
    background: rgba(156, 163, 175, 0.3);
    border-radius: 9999px;
  }
`;

export default function SalesDashboard() {
  const router = useRouter();
  const { pax26, userData } = useGlobalContext();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [selectedReceiptImage, setSelectedReceiptImage] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [processingOrderId, setProcessingOrderId] = useState(null);
  const [processingStatus, setProcessingStatus] = useState(null);

  // Default date range: use plan's salesAnalyticsDays from DB
  // 0 or null = use plan-tier default (enterprise/business → 365, starter → 90, free → 30)
  const planAnalyticsDaysRaw = userData?.paxAI?.salesAnalyticsDays;
  const plan = userData?.paxAI?.plan || "free";

  const getPlanDefaultDays = (p, days) => {
    if (days && days > 0) return days;
    return p === "enterprise" ? 365 : p === "business" ? 180 : p === "starter" ? 90 : 30;
  };

  const defaultDays = getPlanDefaultDays(plan, planAnalyticsDaysRaw);

  const [startDate, setStartDate] = useState(
    new Date(new Date().setDate(new Date().getDate() - defaultDays)).toISOString().split("T")[0]
  );
  const [endDate, setEndDate] = useState(new Date().toISOString().split("T")[0]);
  const [dateInitialized, setDateInitialized] = useState(false);

  // Re-initialize date range once userData actually loads (avoids free-plan default on refresh)
  useEffect(() => {
    if (!userData?.paxAI?.plan) return;  // still loading
    if (dateInitialized) return;         // already set by real data
    const days = getPlanDefaultDays(userData.paxAI.plan, userData.paxAI?.salesAnalyticsDays);
    setStartDate(new Date(new Date().setDate(new Date().getDate() - days)).toISOString().split("T")[0]);
    setDateInitialized(true);
  }, [userData?.paxAI?.plan, userData?.paxAI?.salesAnalyticsDays]);

  const primary = pax26?.primary || "#4f46e5";
  const isDark = pax26?.bg === "#0f172a" || pax26?.bg === "#000000";

  const isFree = plan === "free";
  const isStarter = plan === "starter";

  useEffect(() => {
    setVisibleCount(15); // reset pagination on date change
    fetchAnalytics();
  }, [startDate, endDate]);

  const fetchAnalytics = async () => {
    try {
      setLoading(true);
      const res = await axios.get(`/api/seller/analytics?startDate=${startDate}&endDate=${endDate}`);
      if (res.data.success) {
        setData(res.data);
      } else {
        toast.error(res.data.message);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to load sales analytics");
    } finally {
      setLoading(false);
    }
  };

  const handleOrderStatus = async (orderId, status) => {
    try {
      setProcessingOrderId(orderId);
      setProcessingStatus(status);
      const res = await axios.patch(`/api/seller/orders/${orderId}`, { status });
      if (res.data.success) {
        const msg = status === "confirmed" || status === "paid"
          ? (res.data.customerReceiptSent
            ? "Order confirmed! Branded receipt sent to customer via WhatsApp. "
            : "Order confirmed & marked as paid.")
          : status === "delivered"
          ? "Order marked as delivered! "
          : "Order updated";
        toast.success(msg);
        fetchAnalytics();
      } else {
        toast.error(res.data.message);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to update order");
    } finally {
      setProcessingOrderId(null);
      setProcessingStatus(null);
    }
  };

  const handleExport = async () => {
    if (isFree || isStarter) {
      toast.info("Exporting CSV reports requires Business or Enterprise plan.");
      router.push("/dashboard/billing");
      return;
    }
    try {
      window.open(`/api/seller/analytics?startDate=${startDate}&endDate=${endDate}&export=csv`, "_blank");
    } catch (error) {
      toast.error("Failed to export sales report");
    }
  };

  const metrics = data?.metrics || {};
  const recentOrders = data?.recentOrders || [];
  const [visibleCount, setVisibleCount] = useState(15);
  const visibleOrders = recentOrders.slice(0, visibleCount);
  const hasMore = visibleCount < recentOrders.length;
  const topProducts = data?.topProducts || [];
  const salesTrend = data?.salesTrend || [];

  // Row hover color — subtle in both modes
  const rowHoverBg = isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.035)";

  const getStatusBadgeStyle = (status) => {
    switch (status) {
      case "paid":
      case "confirmed":
        return { bg: "rgba(34,197,94,0.15)", color: "#22c55e", label: "Paid ✓" };
      case "delivered":
        return { bg: "rgba(99,102,241,0.15)", color: "#818cf8", label: "Delivered " };
      case "cancelled":
        return { bg: "rgba(239,68,68,0.15)", color: "#ef4444", label: "Cancelled" };
      case "awaiting_payment":
        return { bg: "rgba(59,130,246,0.15)", color: "#60a5fa", label: "Awaiting Payment" };
      default:
        return { bg: "rgba(234,179,8,0.15)", color: "#eab308", label: status || "Pending" };
    }
  };

  return (
    <>
      <style>{CSS}</style>
      <div className="sd-root min-h-screen px-3 sm:px-6 py-5 sm:py-10" style={{ background: pax26?.bg }}>
        <div className="max-w-7xl mx-auto space-y-5 sm:space-y-6">

          {/* Header & Date Range Select */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b" style={{ borderColor: pax26?.border }}>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight" style={{ color: pax26?.textPrimary }}>Sales Analytics & Orders</h1>
                {isFree && (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-400 border border-amber-500/30">
                    Free Plan
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm mt-0.5" style={{ color: pax26?.textSecondary }}>Verify customer payments, issue receipts, and track business revenue</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              {/* Date inputs */}
              <div className="flex-1 sm:flex-initial flex items-center justify-between sm:justify-start gap-1.5 px-3 py-2 rounded-xl min-w-0" style={{ background: pax26?.secondaryBg, border: `1px solid ${pax26?.border}` }}>
                <Calendar size={15} className="shrink-0" style={{ color: pax26?.textSecondary }} />
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="bg-transparent text-xs sm:text-sm focus:outline-none min-w-0 w-28 sm:w-auto"
                  style={{ color: pax26?.textPrimary }}
                />
                <span className="text-[10px] sm:text-xs uppercase font-medium shrink-0" style={{ color: pax26?.textSecondary }}>to</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="bg-transparent text-xs sm:text-sm focus:outline-none min-w-0 w-28 sm:w-auto"
                  style={{ color: pax26?.textPrimary }}
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleExport}
                  className="flex items-center gap-1.5 px-3.5 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-sm"
                  style={{ background: (isFree || isStarter) ? "rgba(255,255,255,0.05)" : primary, color: "#fff" }}
                >
                  <Download size={15} />
                  <span>Export</span>
                  {(isFree || isStarter) && <Lock size={12} />}
                </button>

                <button
                  onClick={fetchAnalytics}
                  className="p-2 sm:p-2.5 rounded-xl transition-all"
                  style={{ background: pax26?.secondaryBg, border: `1px solid ${pax26?.border}`, color: pax26?.textSecondary }}
                  title="Refresh Data"
                >
                  <RefreshCw size={15} className={loading ? "sd-spin" : ""} />
                </button>
              </div>
            </div>
          </div>

          {/* TOP ANALYTICS SECTION (Revenue Cards, Advanced Metrics, Sales Trend Chart) */}
          <div className="relative space-y-5 sm:space-y-6">

            {/* FREE PLAN PERSUASIVE UPGRADE OVERLAY */}
            {isFree && (
              <div className="absolute inset-0 locked-overlay z-20 flex flex-col items-center justify-center rounded-3xl text-center p-6 sm:p-8 space-y-4 shadow-2xl">
                <div className="w-14 h-14 rounded-2xl flex items-center justify-center bg-gradient-to-br from-indigo-500/20 to-purple-500/20 border border-indigo-500/30 text-indigo-400 shadow-lg">
                  <Crown size={28} />
                </div>

                <div className="max-w-md space-y-2">
                  <h3 className="text-xl sm:text-2xl font-black tracking-tight" style={{ color: "#ffffff" }}>
                    Unlock Revenue Analytics & Trend Charts
                  </h3>
                  <p className="text-xs sm:text-sm text-gray-300 leading-relaxed">
                    Upgrade to Starter, Business, or Enterprise to unlock real-time revenue breakdowns, conversion rates, repeat buyers analytics, and visual sales trends.
                  </p>
                </div>

                <div className="flex items-center justify-center gap-2 flex-wrap text-[11px] text-indigo-300 font-semibold py-1">
                  <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10"> Revenue Breakdown</span>
                  <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10"> Conversion Rate</span>
                  <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10"> Trend Charts</span>
                </div>

                <button
                  onClick={() => router.push("/dashboard/billing")}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-xs sm:text-sm font-extrabold text-white transition-all shadow-xl hover:scale-105 active:scale-100 cursor-pointer"
                  style={{
                    background: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)",
                    boxShadow: "0 10px 25px -5px rgba(79, 70, 229, 0.4)"
                  }}
                >
                  <Sparkles size={16} />
                  <span>Upgrade Plan to Unlock Analytics</span>
                  <ChevronRight size={16} />
                </button>

                <p className="text-[11px] text-emerald-400 font-medium">
                  ✓ Recent Transactions & Payment Receipt verification below are 100% free!
                </p>
              </div>
            )}

            {/* Revenue Breakdown Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="sd-card rounded-2xl p-3.5 sm:p-5 overflow-hidden min-w-0 flex flex-col justify-between" style={{ background: pax26?.secondaryBg, border: `1px solid ${pax26?.border}` }}>
                <div className="flex items-center justify-between mb-1.5 sm:mb-2">
                  <span className="text-[11px] sm:text-xs font-semibold truncate" style={{ color: pax26?.textSecondary }}>Today's Sales</span>
                  <DollarSign size={16} className="shrink-0 ml-1" style={{ color: "#22c55e" }} />
                </div>
                <p className="text-base sm:text-xl md:text-2xl font-black tracking-tight truncate" style={{ color: pax26?.textPrimary }} title={`₦${(metrics.todaySales || 0).toLocaleString()}`}>
                  ₦{isFree ? "•••,•••" : (metrics.todaySales || 0).toLocaleString()}
                </p>
              </div>

              <div className="sd-card rounded-2xl p-3.5 sm:p-5 overflow-hidden min-w-0 flex flex-col justify-between" style={{ background: pax26?.secondaryBg, border: `1px solid ${pax26?.border}` }}>
                <div className="flex items-center justify-between mb-1.5 sm:mb-2">
                  <span className="text-[11px] sm:text-xs font-semibold truncate" style={{ color: pax26?.textSecondary }}>Weekly Sales</span>
                  <TrendingUp size={16} className="shrink-0 ml-1" style={{ color: primary }} />
                </div>
                <p className="text-base sm:text-xl md:text-2xl font-black tracking-tight truncate" style={{ color: pax26?.textPrimary }} title={`₦${(metrics.weeklySales || 0).toLocaleString()}`}>
                  ₦{isFree ? "•••,•••" : (metrics.weeklySales || 0).toLocaleString()}
                </p>
              </div>

              <div className="sd-card rounded-2xl p-3.5 sm:p-5 overflow-hidden min-w-0 flex flex-col justify-between" style={{ background: pax26?.secondaryBg, border: `1px solid ${pax26?.border}` }}>
                <div className="flex items-center justify-between mb-1.5 sm:mb-2">
                  <span className="text-[11px] sm:text-xs font-semibold truncate" style={{ color: pax26?.textSecondary }}>Monthly Sales</span>
                  <ShoppingBag size={16} className="shrink-0 ml-1" style={{ color: "#eab308" }} />
                </div>
                <p className="text-base sm:text-xl md:text-2xl font-black tracking-tight truncate" style={{ color: pax26?.textPrimary }} title={`₦${(metrics.monthlySales || 0).toLocaleString()}`}>
                  ₦{isFree ? "•••,•••" : (metrics.monthlySales || 0).toLocaleString()}
                </p>
              </div>

              <div className="sd-card rounded-2xl p-3.5 sm:p-5 overflow-hidden min-w-0 flex flex-col justify-between" style={{ background: pax26?.secondaryBg, border: `1px solid ${pax26?.border}` }}>
                <div className="flex items-center justify-between mb-1.5 sm:mb-2">
                  <span className="text-[11px] sm:text-xs font-semibold truncate" style={{ color: pax26?.textSecondary }}>Total Revenue</span>
                  <BarChart2 size={16} className="shrink-0 ml-1" style={{ color: "#38bdf8" }} />
                </div>
                <p className="text-base sm:text-xl md:text-2xl font-black tracking-tight truncate" style={{ color: pax26?.textPrimary }} title={`₦${(metrics.totalSales || 0).toLocaleString()}`}>
                  ₦{isFree ? "•••,•••" : (metrics.totalSales || 0).toLocaleString()}
                </p>
              </div>
            </div>

            {/* Detailed Advanced Metrics */}
            <div className="relative grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
              {isStarter && (
                <div className="absolute inset-0 locked-overlay z-10 flex flex-col items-center justify-center rounded-2xl text-center p-4">
                  <Lock size={26} className="text-white mb-1.5" />
                  <h4 className="font-bold text-xs sm:text-sm text-white">Advanced Metrics Locked</h4>
                  <p className="text-[11px] sm:text-xs text-gray-300 max-w-sm mt-1">Upgrade to Business or Enterprise plan to unlock conversion rates, repeat buyers, and trend charts.</p>
                </div>
              )}

              <div className="sd-card rounded-2xl p-3.5 sm:p-5 overflow-hidden min-w-0 flex flex-col justify-between" style={{ background: pax26?.secondaryBg, border: `1px solid ${pax26?.border}` }}>
                <div className="flex items-center justify-between mb-1.5 sm:mb-2">
                  <span className="text-[11px] sm:text-xs font-semibold truncate" style={{ color: pax26?.textSecondary }}>Total Orders</span>
                  <ShoppingBag size={16} className="shrink-0 ml-1" style={{ color: primary }} />
                </div>
                <p className="text-base sm:text-xl md:text-2xl font-black tracking-tight truncate" style={{ color: pax26?.textPrimary }}>{isFree ? "••" : (metrics.totalOrders || 0)}</p>
              </div>

              <div className="sd-card rounded-2xl p-3.5 sm:p-5 overflow-hidden min-w-0 flex flex-col justify-between" style={{ background: pax26?.secondaryBg, border: `1px solid ${pax26?.border}` }}>
                <div className="flex items-center justify-between mb-1.5 sm:mb-2">
                  <span className="text-[11px] sm:text-xs font-semibold truncate" style={{ color: pax26?.textSecondary }}>Conversion Rate</span>
                  <Percent size={16} className="shrink-0 ml-1" style={{ color: "#a78bfa" }} />
                </div>
                <p className="text-base sm:text-xl md:text-2xl font-black tracking-tight truncate" style={{ color: pax26?.textPrimary }}>{isFree ? "••%" : `${metrics.conversionRate || 0}%`}</p>
              </div>

              <div className="sd-card rounded-2xl p-3.5 sm:p-5 overflow-hidden min-w-0 flex flex-col justify-between" style={{ background: pax26?.secondaryBg, border: `1px solid ${pax26?.border}` }}>
                <div className="flex items-center justify-between mb-1.5 sm:mb-2">
                  <span className="text-[11px] sm:text-xs font-semibold truncate" style={{ color: pax26?.textSecondary }}>Average Order</span>
                  <Receipt size={16} className="shrink-0 ml-1" style={{ color: "#fb7185" }} />
                </div>
                <p className="text-base sm:text-xl md:text-2xl font-black tracking-tight truncate" style={{ color: pax26?.textPrimary }}>
                  ₦{isFree ? "•••" : Number(metrics.averageOrderValue || 0).toLocaleString()}
                </p>
              </div>

              <div className="sd-card rounded-2xl p-3.5 sm:p-5 overflow-hidden min-w-0 flex flex-col justify-between" style={{ background: pax26?.secondaryBg, border: `1px solid ${pax26?.border}` }}>
                <div className="flex items-center justify-between mb-1.5 sm:mb-2">
                  <span className="text-[11px] sm:text-xs font-semibold truncate" style={{ color: pax26?.textSecondary }}>Repeat Buyers</span>
                  <Users size={16} className="shrink-0 ml-1" style={{ color: "#22c55e" }} />
                </div>
                <p className="text-base sm:text-xl md:text-2xl font-black tracking-tight truncate" style={{ color: pax26?.textPrimary }}>{isFree ? "••" : (metrics.repeatCustomers || 0)}</p>
              </div>

              <div className="sd-card rounded-2xl p-3.5 sm:p-5 overflow-hidden min-w-0 flex flex-col justify-between col-span-2 sm:col-span-1" style={{ background: pax26?.secondaryBg, border: `1px solid ${pax26?.border}` }}>
                <div className="flex items-center justify-between mb-1.5 sm:mb-2">
                  <span className="text-[11px] sm:text-xs font-semibold truncate" style={{ color: pax26?.textSecondary }}>Paid Orders</span>
                  <ArrowUpRight size={16} className="shrink-0 ml-1" style={{ color: "#22c55e" }} />
                </div>
                <p className="text-base sm:text-xl md:text-2xl font-black tracking-tight truncate" style={{ color: pax26?.textPrimary }}>{isFree ? "••" : (metrics.successfulOrdersCount || 0)}</p>
              </div>
            </div>

            {/* Sales Trend Chart */}
            <div className="relative rounded-2xl p-4 sm:p-6 overflow-hidden" style={{ background: pax26?.secondaryBg, border: `1px solid ${pax26?.border}` }}>
              {isStarter && (
                <div className="absolute inset-0 locked-overlay z-10 flex flex-col items-center justify-center rounded-2xl text-center p-4">
                  <Lock size={30} className="text-white mb-2" />
                  <h4 className="font-bold text-sm text-white">Trend Chart Locked</h4>
                </div>
              )}
              <h3 className="font-bold text-base sm:text-lg mb-4 sm:mb-6" style={{ color: pax26?.textPrimary }}>Sales Trend</h3>
              <div className="h-56 sm:h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={salesTrend}>
                    <defs>
                      <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={primary} stopOpacity={0.4} />
                        <stop offset="95%" stopColor={primary} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" opacity={0.3} />
                    <XAxis dataKey="date" stroke={pax26?.textSecondary} style={{ fontSize: 11 }} />
                    <YAxis stroke={pax26?.textSecondary} style={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        background: pax26?.bg,
                        borderColor: pax26?.border,
                        borderRadius: 12,
                        color: pax26?.textPrimary
                      }}
                    />
                    <Area type="monotone" dataKey="revenue" stroke={primary} fillOpacity={1} fill="url(#colorRevenue)" strokeWidth={2.5} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

          </div>

          {/* Recent Orders & Top Selling Products (UNLOCKED FOR FREE USERS) */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

            {/* Recent Orders */}
            <div className="col-span-1 xl:col-span-2 rounded-2xl overflow-hidden shadow-sm" style={{ background: pax26?.secondaryBg, border: `1px solid ${pax26?.border}` }}>
              <div className="px-4 sm:px-6 py-4 flex items-center justify-between border-b" style={{ borderColor: pax26?.border }}>
                <div>
                  <h3 className="font-bold text-base sm:text-lg" style={{ color: pax26?.textPrimary }}>Recent Transactions</h3>
                  <p className="text-[11px]" style={{ color: pax26?.textSecondary }}>Verify payment receipts and send customer receipts</p>
                </div>
                <span className="text-xs px-2.5 py-1 rounded-full font-medium shrink-0" style={{ background: pax26?.bg, color: pax26?.textSecondary }}>
                  {recentOrders.length} {recentOrders.length === 1 ? 'order' : 'orders'}                </span>
              </div>

              {/* MOBILE CARDS VIEW (< lg) */}
              <div className="block lg:hidden divide-y" style={{ borderColor: pax26?.border }}>
                {recentOrders.length === 0 ? (
                  <div className="text-center py-10 px-4" style={{ color: pax26?.textSecondary }}>
                    <ShoppingBag className="mx-auto mb-2 opacity-40" size={32} />
                    <p className="text-sm">No sales orders recorded</p>
                  </div>
                ) : (
                  visibleOrders.map(order => {
                    const statusBadge = getStatusBadgeStyle(order.status);
                    const isMobileExpanded = selectedOrder?._id === order._id && selectedOrder?._expandedSummary;
                    const deliveryFeeVal = Number(order.deliveryFee) || 0;
                    const totalVal = Number(order.totalPrice) || 0;
                    const subtotalVal = deliveryFeeVal > 0 ? totalVal - deliveryFeeVal : totalVal;

                    return (
                      <div key={order._id} className="p-4 space-y-3" style={{ borderBottom: `1px solid ${pax26?.border}` }}>

                        {/* â”€â”€ Row 1: Customer info + status badge â”€â”€ */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            {/* Name + order code + source */}
                            <div className="flex items-center gap-1.5 flex-wrap mb-1">
                              <span className="font-bold text-sm leading-tight" style={{ color: pax26?.textPrimary }}>
                                {order.customerName || "Storefront Customer"}
                              </span>
                              {order.orderCode && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 shrink-0">
                                  #{order.orderCode}
                                </span>
                              )}
                              {order.orderSource === "storefront" && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0" style={{ background: "rgba(34,197,94,0.12)", color: "#22c55e" }}> Store</span>
                              )}
                            </div>

                            {/* â”€â”€ Phone → inbox thread â”€â”€ */}
                            {(order.whatsappPhone || order.customerPhone) ? (
                              <button
                                onClick={() => router.push(`/dashboard/automations/whatsapp-inbox?phone=${encodeURIComponent(order.whatsappPhone || order.customerPhone)}`)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all active:scale-95"
                                style={{ background: "rgba(99,102,241,0.12)", color: "#818cf8", border: "1px solid rgba(99,102,241,0.25)" }}
                              >
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 2C6.48 2 2 6.48 2 12c0 1.85.5 3.58 1.36 5.07L2 22l5.07-1.36C8.42 21.5 10.15 22 12 22c5.52 0 10-4.48 10-10S17.52 2 12 2z" opacity=".3"/></svg>
                                {order.whatsappPhone || order.customerPhone}
                                <ExternalLink size={10} />
                              </button>
                            ) : (
                              <span className="text-xs" style={{ color: pax26?.textSecondary }}>No phone</span>
                            )}
                          </div>

                          {/* Status badge */}
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0"
                            style={{ background: statusBadge.bg, color: statusBadge.color }}>
                            {statusBadge.label}
                          </span>
                        </div>

                        {/* â”€â”€ Row 2: Total + Order Details toggle â”€â”€ */}
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <span className="text-[10px] uppercase font-semibold block" style={{ color: pax26?.textSecondary }}>Total Amount</span>
                            <span className="text-lg font-black sd-mono" style={{ color: pax26?.textPrimary }}>
                              ₦{totalVal.toLocaleString()}
                            </span>
                          </div>

                          {order.items?.length > 0 && (
                            <button
                              onClick={() => setSelectedOrder(isMobileExpanded ? null : { ...order, _expandedSummary: true })}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all active:scale-95"
                              style={{
                                background: isMobileExpanded ? `${primary}20` : pax26?.bg,
                                color: isMobileExpanded ? primary : pax26?.textSecondary,
                                border: `1px solid ${isMobileExpanded ? primary + "40" : pax26?.border}`,
                              }}
                            >
                              <Package size={13} />
                              {order.items.length} {order.items.length === 1 ? "item" : "items"}
                              <span style={{ fontSize: "10px" }}>{isMobileExpanded ? "▲" : "▼"}</span>
                            </button>
                          )}
                        </div>

                        {/* â”€â”€ Row 3: Expanded Order Details â”€â”€ */}
                        {isMobileExpanded && (
                          <div className="rounded-xl overflow-hidden" style={{ border: `1px solid rgba(99,102,241,0.25)` }}>

                            {/* Items list */}
                            <div className="p-3 space-y-2.5" style={{ background: "rgba(99,102,241,0.04)" }}>
                              <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: pax26?.textSecondary }}>Items Ordered</p>
                              {order.items.map((item, idx) => {
                                const lineTotal = (Number(item.price) || 0) * (Number(item.quantity) || 1);
                                const variantStr = (item.selectedVariants || []).map(v => `${v.label}: ${v.value}`).join(" · ");
                                return (
                                  <div key={idx} className="flex items-center gap-2.5">
                                    {item.imageUrl ? (
                                      <img src={item.imageUrl} alt={item.name} className="w-10 h-10 rounded-lg object-cover shrink-0" style={{ border: `1px solid ${pax26?.border}` }} />
                                    ) : (
                                      <div className="w-10 h-10 rounded-lg shrink-0 flex items-center justify-center text-base" style={{ background: pax26?.bg }}></div>
                                    )}
                                    <div className="flex-1 min-w-0">
                                      <p className="text-xs font-bold truncate" style={{ color: pax26?.textPrimary }}>
                                        {item.quantity > 1 ? <span style={{ color: primary }}>{item.quantity}Ã— </span> : null}{item.name}
                                      </p>
                                      {variantStr && <p className="text-[10px]" style={{ color: "#818cf8" }}>{variantStr}</p>}
                                    </div>
                                    <span className="text-xs font-bold shrink-0 sd-mono" style={{ color: pax26?.textPrimary }}>₦{lineTotal.toLocaleString()}</span>
                                  </div>
                                );
                              })}
                            </div>

                            {/* Pricing breakdown */}
                            <div className="px-3 py-2.5 space-y-1.5" style={{ borderTop: `1px solid rgba(99,102,241,0.15)`, background: "rgba(99,102,241,0.02)" }}>
                              <div className="flex justify-between text-xs">
                                <span style={{ color: pax26?.textSecondary }}>Subtotal</span>
                                <span className="font-semibold sd-mono" style={{ color: pax26?.textPrimary }}>₦{subtotalVal.toLocaleString()}</span>
                              </div>
                              {deliveryFeeVal > 0 && (
                                <div className="flex justify-between text-xs">
                                  <span style={{ color: pax26?.textSecondary }}>Delivery fee</span>
                                  <span className="font-semibold sd-mono" style={{ color: pax26?.textPrimary }}>₦{deliveryFeeVal.toLocaleString()}</span>
                                </div>
                              )}
                              {order.selectedZoneName && (
                                <div className="flex justify-between text-[10px]">
                                  <span style={{ color: pax26?.textSecondary }}>Zone</span>
                                  <span style={{ color: pax26?.textPrimary }}>{order.selectedZoneName}</span>
                                </div>
                              )}
                              {order.deliveryZoneTimeframe && (
                                <div className="flex justify-between text-[10px]">
                                  <span style={{ color: pax26?.textSecondary }}>Est. delivery</span>
                                  <span style={{ color: "#818cf8", fontWeight: 700 }}> {order.deliveryZoneTimeframe}</span>
                                </div>
                              )}
                              {order.fulfillmentMethod && (
                                <div className="flex justify-between text-[10px]">
                                  <span style={{ color: pax26?.textSecondary }}>Fulfillment</span>
                                  <span style={{ color: pax26?.textPrimary }}>{order.fulfillmentMethod === "pickup" ? " Store Pick-up" : " Home Delivery"}</span>
                                </div>
                              )}
                              {(order.deliveryAddress || order.deliveryLocation) && (
                                <div className="flex justify-between text-[10px] gap-4">
                                  <span className="shrink-0" style={{ color: pax26?.textSecondary }}>Address</span>
                                  <span className="text-right" style={{ color: pax26?.textPrimary }}>{order.deliveryAddress || order.deliveryLocation}</span>
                                </div>
                              )}
                              <div className="flex justify-between text-xs font-bold pt-1" style={{ borderTop: `1px solid ${pax26?.border}` }}>
                                <span style={{ color: pax26?.textSecondary }}>Grand Total</span>
                                <span className="sd-mono" style={{ color: "#22c55e" }}>₦{totalVal.toLocaleString()}</span>
                              </div>
                            </div>

                            {/* Open chat CTA */}
                            {(order.whatsappPhone || order.customerPhone) && (
                              <button
                                onClick={() => router.push(`/dashboard/automations/whatsapp-inbox?phone=${encodeURIComponent(order.whatsappPhone || order.customerPhone)}`)}
                                className="w-full flex items-center justify-center gap-2 py-2.5 text-xs font-bold transition-all"
                                style={{ background: "rgba(99,102,241,0.1)", color: "#818cf8", borderTop: `1px solid rgba(99,102,241,0.2)` }}
                              >
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 2C6.48 2 2 6.48 2 12c0 1.85.5 3.58 1.36 5.07L2 22l5.07-1.36C8.42 21.5 10.15 22 12 22c5.52 0 10-4.48 10-10S17.52 2 12 2z" opacity=".3"/></svg>
                                Open conversation with {order.whatsappPhone || order.customerPhone}
                                <ExternalLink size={11} />
                              </button>
                            )}
                          </div>
                        )}

                        {/* â”€â”€ Row 4: Action buttons â”€â”€ */}
                        {order.status === "pending" && (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleOrderStatus(order._id, "confirmed")}
                              disabled={processingOrderId === order._id}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold transition-all disabled:opacity-50"
                              style={{ background: "rgba(34,197,94,0.15)", color: "#22c55e", border: "1px solid rgba(34,197,94,0.25)" }}
                            >
                              {processingOrderId === order._id && processingStatus === "confirmed" ? (
                                <RefreshCw size={13} className="sd-spin" />
                              ) : <CheckCircle size={13} />}
                              {processingOrderId === order._id && processingStatus === "confirmed" ? "Confirming..." : "Confirm Payment"}
                            </button>
                            <button
                              onClick={() => handleOrderStatus(order._id, "cancelled")}
                              disabled={processingOrderId === order._id}
                              className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold transition-all disabled:opacity-50"
                              style={{ background: "rgba(239,68,68,0.12)", color: "#ef4444", border: "1px solid rgba(239,68,68,0.2)" }}
                            >
                              {processingOrderId === order._id && processingStatus === "cancelled" ? (
                                <RefreshCw size={13} className="sd-spin" />
                              ) : <XCircle size={13} />}
                              Cancel
                            </button>
                          </div>
                        )}

                        {/* â”€â”€ Mark Delivered CTA (paid/confirmed orders only) â”€â”€ */}
                        {(order.status === "paid" || order.status === "confirmed") && (
                          <button
                            onClick={() => handleOrderStatus(order._id, "delivered")}
                            disabled={processingOrderId === order._id}
                            className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold transition-all disabled:opacity-50"
                            style={{ background: "rgba(99,102,241,0.12)", color: "#818cf8", border: "1px solid rgba(99,102,241,0.25)" }}
                          >
                            {processingOrderId === order._id && processingStatus === "delivered" ? (
                              <RefreshCw size={13} className="sd-spin" />
                            ) : <span style={{ fontSize: "13px" }}></span>}
                            {processingOrderId === order._id && processingStatus === "delivered" ? "Updating..." : "Mark as Delivered"}
                          </button>
                        )}

                        {/* â”€â”€ Row 5: Timestamp â”€â”€ */}
                        <div className="flex items-center gap-1.5 text-[10px]" style={{ color: pax26?.textSecondary }}>
                          <Clock size={11} className="opacity-60 shrink-0" />
                          <span>{new Date(order.createdAt).toLocaleDateString()} at {new Date(order.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                        </div>

                      </div>
                    );
                  })
                )}
              </div>

              {/* DESKTOP TABLE VIEW (>= lg) */}
              <div className="hidden lg:block overflow-x-auto custom-scrollbar">
                <table className="w-full text-left text-xs border-collapse" style={{ minWidth: "700px" }}>
                  <thead>
                    <tr style={{ background: pax26?.bg, borderBottom: `1px solid ${pax26?.border}` }}>
                      <th className="px-4 py-3 font-bold uppercase tracking-wider text-gray-400 whitespace-nowrap" style={{ width: "28%" }}>Customer</th>
                      <th className="px-4 py-3 font-bold uppercase tracking-wider text-gray-400 whitespace-nowrap" style={{ width: "14%" }}>Total</th>
                      <th className="px-4 py-3 font-bold uppercase tracking-wider text-gray-400 whitespace-nowrap" style={{ width: "10%" }}>Receipt</th>
                      <th className="px-4 py-3 font-bold uppercase tracking-wider text-gray-400 whitespace-nowrap" style={{ width: "12%" }}>Status</th>
                      <th className="px-4 py-3 font-bold uppercase tracking-wider text-gray-400 whitespace-nowrap" style={{ width: "20%" }}>Actions</th>
                      <th className="px-4 py-3 font-bold uppercase tracking-wider text-gray-400 whitespace-nowrap" style={{ width: "16%" }}>Date & Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ divideColor: pax26?.border }}>
                    {recentOrders.length === 0 ? (
                      <tr>
                        <td colSpan="6" className="text-center py-8" style={{ color: pax26?.textSecondary }}>No sales orders recorded</td>
                      </tr>
                    ) : (
                      visibleOrders.map(order => {
                        const isExpanded = selectedOrder?._id === order._id && selectedOrder?._expandedSummary;
                        const deliveryFeeVal = Number(order.deliveryFee) || 0;
                        const totalVal = Number(order.totalPrice) || 0;
                        const subtotalVal = deliveryFeeVal > 0 ? totalVal - deliveryFeeVal : totalVal;

                        return (
                        <React.Fragment key={order._id}>
                        <tr
                          className="sd-table-row"
                          style={{ "--sd-row-hover": rowHoverBg }}
                        >
                          <td className="px-4 py-3" style={{ verticalAlign: "top", maxWidth: "200px" }}>
                            <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                              <p className="font-bold text-xs truncate" style={{ color: pax26?.textPrimary, maxWidth: "120px" }}>{order.customerName || "Customer"}</p>
                              {order.orderCode && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 shrink-0">
                                  #{order.orderCode}
                                </span>
                              )}
                              {order.orderSource === "storefront" && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0" style={{ background: "rgba(34,197,94,0.12)", color: "#22c55e" }}></span>
                              )}
                            </div>
                            {(order.whatsappPhone || order.customerPhone) ? (
                              <button
                                onClick={() => router.push(`/dashboard/automations/whatsapp-inbox?phone=${encodeURIComponent(order.whatsappPhone || order.customerPhone)}`)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all hover:opacity-80"
                                style={{ background: "rgba(99,102,241,0.12)", color: "#818cf8", border: "1px solid rgba(99,102,241,0.2)" }}
                                title="Open WhatsApp conversation"
                              >
                                <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 2C6.48 2 2 6.48 2 12c0 1.85.5 3.58 1.36 5.07L2 22l5.07-1.36C8.42 21.5 10.15 22 12 22c5.52 0 10-4.48 10-10S17.52 2 12 2z" opacity=".3"/></svg>
                                {order.customerPhone}
                              </button>
                            ) : (
                              <p className="text-[10px]" style={{ color: pax26?.textSecondary }}>No phone yet</p>
                            )}
                            {order.items?.length > 0 && (
                              <button
                                onClick={() => setSelectedOrder(isExpanded ? null : { ...order, _expandedSummary: true })}
                                className="text-[9px] font-semibold text-emerald-400 mt-0.5 flex items-center gap-1 hover:text-emerald-300 transition-colors"
                                style={{ background: "none", border: "none", cursor: "pointer", padding: 0 }}
                              >
                                 {order.items.length} {order.items.length === 1 ? "item" : "items"} — {isExpanded ? "▲ Hide" : "▼ View"}
                              </button>
                            )}
                          </td>
                          <td className="px-4 py-3 font-bold sd-mono whitespace-nowrap text-xs" style={{ color: pax26?.textPrimary }}>
                            ₦{(order.totalPrice || 0).toLocaleString()}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            {order.paymentReceiptUrl ? (
                              <div className="flex flex-col gap-1 items-start">
                                <img
                                  src={order.paymentReceiptUrl}
                                  alt="Receipt thumbnail"
                                  className="w-10 h-10 object-cover rounded border cursor-pointer hover:opacity-80 transition-opacity"
                                  style={{ borderColor: pax26?.border }}
                                  onClick={() => {
                                    setSelectedReceiptImage(order.paymentReceiptUrl);
                                    setSelectedOrder(order);
                                  }}
                                />
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <a
                                    href={order.paymentReceiptUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-0.5 text-[10px] font-bold hover:underline"
                                    style={{ color: primary }}
                                  >
                                    <ExternalLink size={10} /> Link
                                  </a>
                                  <span className="text-[9px] font-semibold opacity-75" style={{ color: pax26?.textSecondary }}>
                                     {new Date(order.paymentReceiptSubmittedAt || order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <span className="text-[10px]" style={{ color: pax26?.textSecondary }}>No receipt</span>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {(() => {
                              const badge = getStatusBadgeStyle(order.status);
                              return (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold"
                                  style={{ background: badge.bg, color: badge.color }}>
                                  {badge.label}
                                </span>
                              );
                            })()}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {order.status === "pending" && (
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => handleOrderStatus(order._id, "confirmed")}
                                  disabled={processingOrderId === order._id}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                  style={{ background: "rgba(34,197,94,0.15)", color: "#22c55e" }}
                                  title="Confirm payment & mark as paid"
                                >
                                  {processingOrderId === order._id && processingStatus === "confirmed" ? (
                                    <RefreshCw size={12} className="sd-spin" />
                                  ) : (
                                    <CheckCircle size={12} />
                                  )}
                                  {processingOrderId === order._id && processingStatus === "confirmed" ? "Saving..." : "Confirm Payment"}
                                </button>
                                <button
                                  onClick={() => handleOrderStatus(order._id, "cancelled")}
                                  disabled={processingOrderId === order._id}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                  style={{ background: "rgba(239,68,68,0.15)", color: "#ef4444" }}
                                  title="Cancel order"
                                >
                                  {processingOrderId === order._id && processingStatus === "cancelled" ? (
                                    <RefreshCw size={12} className="sd-spin" />
                                  ) : (
                                    <XCircle size={12} />
                                  )}
                                </button>
                              </div>
                            )}
                            {(order.status === "paid" || order.status === "confirmed") && (
                              <button
                                onClick={() => handleOrderStatus(order._id, "delivered")}
                                disabled={processingOrderId === order._id}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                style={{ background: "rgba(99,102,241,0.12)", color: "#818cf8", border: "1px solid rgba(99,102,241,0.25)" }}
                                title="Mark order as delivered"
                              >
                                {processingOrderId === order._id && processingStatus === "delivered" ? (
                                  <RefreshCw size={12} className="sd-spin" />
                                ) : (
                                  <span style={{ fontSize: "11px" }}></span>
                                )}
                                {processingOrderId === order._id && processingStatus === "delivered" ? "Updating..." : "Mark Delivered"}
                              </button>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap" style={{ color: pax26?.textSecondary }}>
                            <div className="flex flex-col text-xs">
                              <span className="font-semibold">{new Date(order.createdAt).toLocaleDateString()}</span>
                              <span className="text-[10px] opacity-75">{new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            </div>
                          </td>
                        </tr>

                        {/* â”€â”€ Expandable Order Summary Row â”€â”€ */}
                        {isExpanded && (
                          <tr style={{ background: pax26?.bg === "#0f172a" ? "rgba(99,102,241,0.04)" : "rgba(99,102,241,0.03)" }}>
                            <td colSpan="6" className="px-4 pb-4 pt-0">
                              <div style={{ border: `1px solid rgba(99,102,241,0.2)`, borderRadius: "14px", padding: "16px", marginTop: "4px" }}>

                                {/* Inbox warning banner */}
                                <div style={{ background: "rgba(234,179,8,0.1)", border: "1px solid rgba(234,179,8,0.3)", borderRadius: "10px", padding: "10px 14px", marginBottom: "14px", display: "flex", alignItems: "flex-start", gap: "8px" }}>
                                  <AlertCircle size={14} style={{ color: "#eab308", flexShrink: 0, marginTop: "1px" }} />
                                  <div>
                                    <p style={{ margin: 0, fontSize: "11px", fontWeight: 800, color: "#eab308" }}>Always verify in WhatsApp Inbox</p>
                                    <p style={{ margin: "2px 0 0", fontSize: "10px", color: pax26?.textSecondary, lineHeight: 1.5 }}>
                                      The order summary below comes from the storefront database. While highly accurate, always cross-check with the customer&apos;s original message in the WhatsApp Inbox — it is the 100% source of truth.{" "}
                                      {(order.whatsappPhone || order.customerPhone) && (
                                        <button
                                          onClick={() => router.push(`/dashboard/automations/whatsapp-inbox?phone=${encodeURIComponent(order.whatsappPhone || order.customerPhone)}`)}
                                          style={{ background: "none", border: "none", cursor: "pointer", color: "#6366f1", fontWeight: 700, fontSize: "10px", padding: 0, textDecoration: "underline" }}
                                        >
                                          Open inbox for {order.whatsappPhone || order.customerPhone} →
                                        </button>
                                      )}
                                    </p>
                                  </div>
                                </div>

                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                                  {/* Items */}
                                  <div>
                                    <p style={{ margin: "0 0 8px", fontSize: "10px", fontWeight: 800, color: pax26?.textSecondary, textTransform: "uppercase", letterSpacing: "0.08em" }}>Items Ordered</p>
                                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                      {(order.items || []).map((item, idx) => {
                                        const lineTotal = (Number(item.price) || 0) * (Number(item.quantity) || 1);
                                        const variantStr = (item.selectedVariants || []).map(v => `${v.label}: ${v.value}`).join(", ");
                                        return (
                                          <div key={idx} style={{ display: "flex", alignItems: "flex-start", gap: "8px", padding: "8px 10px", borderRadius: "8px", background: pax26?.bg === "#0f172a" ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.04)" }}>
                                            {item.imageUrl && (
                                              <img src={item.imageUrl} alt={item.name} style={{ width: "32px", height: "32px", borderRadius: "6px", objectFit: "cover", flexShrink: 0 }} />
                                            )}
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                              <p style={{ margin: 0, fontSize: "11px", fontWeight: 700, color: pax26?.textPrimary }}>{item.quantity > 1 ? `${item.quantity}x ` : ""}{item.name}</p>
                                              {variantStr && <p style={{ margin: "1px 0 0", fontSize: "9px", color: "#6366f1", fontWeight: 600 }}>{variantStr}</p>}
                                            </div>
                                            <span style={{ fontSize: "11px", fontWeight: 700, color: pax26?.textPrimary, whiteSpace: "nowrap" }}>₦{lineTotal.toLocaleString()}</span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  {/* Order details */}
                                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                                    <div>
                                      <p style={{ margin: "0 0 8px", fontSize: "10px", fontWeight: 800, color: pax26?.textSecondary, textTransform: "uppercase", letterSpacing: "0.08em" }}>Order Details</p>
                                      <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                                        {[
                                          { label: "Products Subtotal", value: `₦${subtotalVal.toLocaleString()}` },
                                          deliveryFeeVal > 0 && { label: "Delivery Fee", value: `₦${deliveryFeeVal.toLocaleString()}` },
                                          order.selectedZoneName && { label: "Delivery Zone", value: order.selectedZoneName },
                                          order.deliveryZoneTimeframe && { label: "Est. Timeframe", value: ` ${order.deliveryZoneTimeframe}` },
                                          { label: "Grand Total", value: `₦${totalVal.toLocaleString()}`, bold: true },
                                          order.deliveryAddress && { label: "Address", value: order.deliveryAddress || order.deliveryLocation },
                                          order.fulfillmentMethod && { label: "Fulfillment", value: order.fulfillmentMethod === "pickup" ? "Store Pick-up" : "Home Delivery" },
                                          order.orderSource && { label: "Order Source", value: order.orderSource === "storefront" ? " Storefront" : " WhatsApp Chat" },
                                        ].filter(Boolean).map((row, i) => (
                                          <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", padding: "3px 0", borderBottom: `1px solid rgba(255,255,255,0.05)` }}>
                                            <span style={{ color: pax26?.textSecondary }}>{row.label}</span>
                                            <span style={{ fontWeight: row.bold ? 800 : 600, color: row.bold ? "#22c55e" : pax26?.textPrimary }}>{row.value}</span>
                                          </div>
                                        ))}
                                      </div>
                                    </div>

                                    {(order.whatsappPhone || order.customerPhone) && (
                                      <button
                                        onClick={() => router.push(`/dashboard/automations/whatsapp-inbox?phone=${encodeURIComponent(order.whatsappPhone || order.customerPhone)}`)}
                                        style={{ display: "flex", alignItems: "center", gap: "6px", padding: "8px 14px", borderRadius: "8px", background: "rgba(99,102,241,0.12)", border: "1px solid rgba(99,102,241,0.25)", color: "#818cf8", fontSize: "11px", fontWeight: 700, cursor: "pointer" }}
                                      >
                                        <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 2C6.48 2 2 6.48 2 12c0 1.85.5 3.58 1.36 5.07L2 22l5.07-1.36C8.42 21.5 10.15 22 12 22c5.52 0 10-4.48 10-10S17.52 2 12 2z" opacity=".3"/></svg>
                                        Open conversation with {order.whatsappPhone || order.customerPhone} →
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                        </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Load More / Pagination */}
              {recentOrders.length > 15 && (
                <div className="flex items-center justify-between px-4 sm:px-6 py-3 border-t" style={{ borderColor: pax26?.border }}>
                  <span className="text-xs" style={{ color: pax26?.textSecondary }}>
                    Showing {Math.min(visibleCount, recentOrders.length)} of {recentOrders.length} orders
                  </span>
                  <div className="flex items-center gap-2">
                    {visibleCount > 15 && (
                      <button
                        onClick={() => setVisibleCount(v => Math.max(15, v - 15))}
                        className="text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors"
                        style={{ background: pax26?.bg, border: `1px solid ${pax26?.border}`, color: pax26?.textSecondary }}
                      >
                        ← Previous
                      </button>
                    )}
                    {hasMore && (
                      <button
                        onClick={() => setVisibleCount(v => v + 15)}
                        className="text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors"
                        style={{ background: `${pax26?.primary}18`, border: `1px solid ${pax26?.primary}35`, color: pax26?.primary }}
                      >
                        Load 15 more →
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Top Products */}
            <div className="relative col-span-1 rounded-2xl overflow-hidden shadow-sm" style={{ background: pax26?.secondaryBg, border: `1px solid ${pax26?.border}` }}>
              <div className="px-4 sm:px-6 py-4 border-b" style={{ borderColor: pax26?.border }}>
                <h3 className="font-bold text-base sm:text-lg" style={{ color: pax26?.textPrimary }}>Top-Selling Products</h3>
              </div>

              <div className="p-4 space-y-3 sm:space-y-4">
                {topProducts.length === 0 ? (
                  <p className="text-center py-8 text-xs" style={{ color: pax26?.textSecondary }}>No product sales recorded</p>
                ) : (
                  topProducts.map((p, idx) => (
                    <div key={p.id || idx} className="flex items-center justify-between gap-3 py-2 border-b last:border-0 min-w-0" style={{ borderColor: pax26?.border }}>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-bold truncate" style={{ color: pax26?.textPrimary }}>{p.name || "Product"}</p>
                        <p className="text-[10px] sd-mono" style={{ color: pax26?.textSecondary }}>{p.count} units sold</p>
                      </div>
                      <p className="text-xs sm:text-sm font-bold sd-mono shrink-0" style={{ color: "#22c55e" }}>
                        ₦{(p.revenue || 0).toLocaleString()}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

          </div>

        </div>
      </div>

      {/* Receipt Image Modal */}
      {selectedReceiptImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm transition-all"
          onClick={() => { setSelectedReceiptImage(null); setSelectedOrder(null); }}
        >
          <div
            className="relative max-w-2xl w-full rounded-2xl overflow-hidden shadow-2xl border flex flex-col max-h-[90vh]"
            style={{ background: pax26?.secondaryBg || "#1e293b", borderColor: pax26?.border || "#334155" }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between px-4 sm:px-6 py-4 border-b gap-3" style={{ borderColor: pax26?.border || "#334155" }}>
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-base sm:text-lg" style={{ color: pax26?.textPrimary || "#ffffff" }}>Payment Receipt</h3>
                {selectedOrder && (
                  <div className="mt-1 flex flex-col gap-1">
                    <p className="text-xs leading-normal" style={{ color: pax26?.textSecondary || "#94a3b8" }}>
                      Order <strong>#{selectedOrder.orderCode || selectedOrder._id?.toString()?.slice(-6)}</strong> for <strong>{selectedOrder.customerName || "Customer"}</strong> ({selectedOrder.customerPhone}) - <span className="font-bold text-emerald-400">₦{selectedOrder.totalPrice?.toLocaleString()}</span>
                    </p>
                    {selectedOrder.items?.length > 0 && (
                      <div className="text-[11px] p-2 rounded-lg bg-black/30 border border-slate-700/50 mt-1 max-h-24 overflow-y-auto">
                        <p className="font-bold text-slate-300 mb-0.5"> Ordered Products:</p>
                        <ul className="space-y-0.5 text-slate-400">
                          {selectedOrder.items.map((item, idx) => (
                            <li key={idx} className="flex items-center justify-between text-[10px]">
                              <span>• {item.quantity}x {item.name}</span>
                              <span className="font-mono text-emerald-400 font-bold">₦{(item.price * item.quantity).toLocaleString()}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {selectedOrder.deliveryLocation && (
                      <p className="text-[11px] font-semibold text-sky-400 flex items-center gap-1 mt-0.5">
                        <span> Delivery Address:</span>
                        <span className="truncate">{selectedOrder.deliveryLocation}</span>
                      </p>
                    )}
                    <p className="text-[10px] font-medium text-amber-400 flex items-center gap-1 mt-0.5">
                      <span> Receipt Received:</span>
                      <span className="font-bold">
                        {selectedOrder.paymentReceiptSubmittedAt
                          ? new Date(selectedOrder.paymentReceiptSubmittedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
                          : new Date(selectedOrder.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                      </span>
                    </p>
                  </div>
                )}
              </div>
              <button
                onClick={() => { setSelectedReceiptImage(null); setSelectedOrder(null); }}
                className="p-1 rounded-lg hover:bg-white/10 transition-all shrink-0"
                style={{ color: pax26?.textSecondary || "#94a3b8" }}
              >
                <XCircle size={22} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-auto p-4 flex justify-center items-center bg-black/40">
              <img
                src={selectedReceiptImage}
                alt="Payment Receipt Preview"
                className="max-h-[45vh] sm:max-h-[50vh] max-w-full object-contain rounded-lg shadow-md"
              />
            </div>

            {/* Modal Footer */}
            {selectedOrder && selectedOrder.status === "pending" && (
              <div className="flex items-center justify-end gap-2.5 px-4 sm:px-6 py-3 border-t" style={{ borderColor: pax26?.border || "#334155" }}>
                <button
                  onClick={() => {
                    handleOrderStatus(selectedOrder._id, "cancelled");
                    setSelectedReceiptImage(null);
                    setSelectedOrder(null);
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold transition-all hover:bg-opacity-25"
                  style={{ background: "rgba(239, 68, 68, 0.15)", color: "#ef4444" }}
                >
                  Cancel Order
                </button>
                <button
                  onClick={() => {
                    handleOrderStatus(selectedOrder._id, "confirmed");
                    setSelectedReceiptImage(null);
                    setSelectedOrder(null);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold transition-all hover:bg-opacity-25"
                  style={{ background: "rgba(34, 197, 94, 0.15)", color: "#22c55e" }}
                >
                  Confirm Payment & Send Receipt
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
