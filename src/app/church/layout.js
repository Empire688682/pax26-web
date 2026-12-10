/**
 * Church layout root — intentionally minimal.
 * Bypasses the Pax26 AppProvider / ClientWrapper entirely so that
 * fetchUser is never called on church pages (they use ChurchToken, not UserToken).
 * Inherits fonts + ThemeProvider from the root layout only.
 */

export const metadata = {
  title: {
    default: "Pax26 Church — Members, Broadcasts & WhatsApp Management",
    template: "%s | Pax26 Church",
  },
  description:
    "Manage your church members, send WhatsApp broadcasts, track attendance, run follow-ups, and grow your congregation — all in one platform powered by Pax26.",
  keywords: [
    "church management software",
    "church WhatsApp broadcasts",
    "church member management",
    "church attendance tracker",
    "church follow-up system",
    "Pax26 church",
  ],
  openGraph: {
    title: "Pax26 Church — Members, Broadcasts & WhatsApp Management",
    description:
      "Send WhatsApp broadcasts, manage members, track attendance, and grow your congregation with Pax26 Church.",
    url: "https://www.pax26.com/church",
    siteName: "Pax26 Church",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Pax26 Church — Members, Broadcasts & WhatsApp Management",
    description:
      "Send WhatsApp broadcasts, manage members, track attendance, and grow your congregation with Pax26 Church.",
  },
};

export default function ChurchLayout({ children }) {
  return <>{children}</>;
}
