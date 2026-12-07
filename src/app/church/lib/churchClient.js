"use client";
/**
 * Tiny client for church API. Cookie-based auth on same origin.
 */

export async function churchApi(path, { method = "GET", body, token } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`; // future mobile

  const res = await fetch(`/api/church/v1${path}`, {
    method,
    headers,
    credentials: "include",
    body: body ? JSON.stringify(body) : undefined,
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    const err = new Error(json.message || "Request failed");
    err.code = json.code;
    err.status = res.status;
    throw err;
  }
  return json.data;
}

export const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—";

export const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";

export const statusColor = (s) =>
  ({
    active: "bg-green-100 text-green-800",
    new: "bg-blue-100 text-blue-800",
    visitor: "bg-purple-100 text-purple-800",
    inactive: "bg-gray-100 text-gray-600",
    converted: "bg-emerald-100 text-emerald-800",
    returning: "bg-amber-100 text-amber-800",
    lost: "bg-red-100 text-red-700",
    pending: "bg-yellow-100 text-yellow-800",
    done: "bg-green-100 text-green-800",
  }[s] || "bg-gray-100 text-gray-700");
