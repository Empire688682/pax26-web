/**
 * Church layout root — intentionally minimal.
 * Bypasses the Pax26 AppProvider / ClientWrapper entirely so that
 * fetchUser is never called on church pages (they use ChurchToken, not UserToken).
 * Inherits fonts + ThemeProvider from the root layout only.
 */
export default function ChurchLayout({ children }) {
  return <>{children}</>;
}
