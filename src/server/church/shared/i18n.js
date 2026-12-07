/**
 * Pax26 Church — i18n and localisation helpers.
 *
 * Phase 6 groundwork:
 *   - Phone normalisation to E.164 (Nigerian default + international support)
 *   - Date formatting in church timezone
 *   - Currency formatting per country
 *
 * Full i18n (translated strings) lives in a future dedicated pass.
 * For now all UI strings are English; the infrastructure is here.
 */

/** Supported country dial codes */
const COUNTRY_CODES = {
  NG: "234", GH: "233", KE: "254", ZA: "27",
  GB: "44",  US: "1",   AE: "971",
};

/**
 * Normalise a phone string to E.164 digits (no leading +).
 * Default country: NG (Nigeria).
 * Returns "" if the input can't be normalised.
 */
export function normalizePhone(raw, countryCode = "NG") {
  if (!raw) return "";
  const digits = String(raw).replace(/[^\d]/g, "");
  if (!digits) return "";

  const dialCode = COUNTRY_CODES[countryCode] ?? "234";

  // Already international (starts with country code or 00...)
  if (digits.startsWith(dialCode)) return digits;
  if (digits.startsWith("00")) return digits.slice(2);

  // Local format: leading 0 → strip and prepend dial code
  if (digits.startsWith("0")) return `${dialCode}${digits.slice(1)}`;

  // Looks like it's already without the leading 0
  if (digits.length <= 10) return `${dialCode}${digits}`;

  return digits;
}

/**
 * Format a date in a specific IANA timezone.
 * Falls back to UTC if timezone is invalid.
 */
export function formatDateInTimezone(date, timezone = "Africa/Lagos", opts = {}) {
  try {
    return new Intl.DateTimeFormat("en-NG", {
      timeZone: timezone,
      dateStyle: "medium",
      timeStyle: opts.time ? "short" : undefined,
      ...opts,
    }).format(new Date(date));
  } catch {
    return new Date(date).toISOString();
  }
}

/**
 * Format currency.
 * Default: NGN.
 */
export function formatCurrency(amount, currency = "NGN", locale = "en-NG") {
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Number(amount));
  } catch {
    return `${currency} ${Number(amount).toLocaleString()}`;
  }
}

/** Countries supported in this phase */
export const SUPPORTED_COUNTRIES = [
  { code: "NG", name: "Nigeria",      currency: "NGN", timezone: "Africa/Lagos"        },
  { code: "GH", name: "Ghana",        currency: "GHS", timezone: "Africa/Accra"        },
  { code: "KE", name: "Kenya",        currency: "KES", timezone: "Africa/Nairobi"      },
  { code: "ZA", name: "South Africa", currency: "ZAR", timezone: "Africa/Johannesburg" },
  { code: "GB", name: "United Kingdom",currency:"GBP", timezone: "Europe/London"       },
  { code: "US", name: "United States",currency: "USD", timezone: "America/New_York"    },
];
