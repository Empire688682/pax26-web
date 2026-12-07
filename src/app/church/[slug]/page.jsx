/**
 * Public church portal — /church/[slug]
 * Server component: fetches public church profile and renders it.
 * Only explicitly published fields are shown — no member data ever exposed.
 */
import { notFound } from "next/navigation";
import { connectDb } from "@/app/ults/db/ConnectDb";
import ChurchModel from "@/server/church/tenancy/churchModel";

export async function generateMetadata({ params }) {
  try {
    await connectDb();
    const church = await ChurchModel.findOne({ slug: params.slug, status: "active" })
      .select("name tagline logoUrl")
      .lean();
    if (!church) return { title: "Church Not Found" };
    return {
      title: `${church.name} | Pax26 Church`,
      description: church.tagline || `Welcome to ${church.name}`,
      openGraph: { images: church.logoUrl ? [church.logoUrl] : [] },
    };
  } catch {
    return { title: "Pax26 Church" };
  }
}

export default async function PublicChurchPage({ params }) {
  await connectDb();

  const church = await ChurchModel.findOne({ slug: params.slug, status: "active" })
    .select("name slug tagline about logoUrl bannerUrl address city state country phone email website denomination churchType timezone languages serviceSchedules branding")
    .lean();

  if (!church) notFound();

  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <div className="min-h-screen bg-white">
      {/* Hero */}
      <div
        className="relative h-48 md:h-64 w-full"
        style={{ background: church.branding?.primaryColor ? `linear-gradient(135deg, ${church.branding.primaryColor}, #1e3a8a)` : "linear-gradient(135deg, #1e40af, #1e3a8a)" }}
      >
        {church.bannerUrl && (
          <img src={church.bannerUrl} alt="" className="absolute inset-0 w-full h-full object-cover opacity-30" />
        )}
        <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          {church.logoUrl ? (
            <img src={church.logoUrl} alt={church.name} className="w-20 h-20 rounded-2xl shadow-lg object-cover mb-3 border-4 border-white/30" />
          ) : (
            <div className="w-20 h-20 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center mb-3 border-4 border-white/30">
              <span className="text-white text-3xl font-bold">{church.name[0]}</span>
            </div>
          )}
          <h1 className="text-white text-2xl md:text-3xl font-bold drop-shadow">{church.name}</h1>
          {church.tagline && <p className="text-white/80 text-sm mt-1 max-w-md">{church.tagline}</p>}
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-8 space-y-8">

        {/* Quick info */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {(church.city || church.address) && (
            <div className="flex gap-2 items-start">
              <span className="text-lg">📍</span>
              <div>
                <div className="text-xs text-gray-400 font-medium">Location</div>
                <div className="text-sm text-gray-800">{[church.city, church.state, church.country].filter(Boolean).join(", ")}</div>
              </div>
            </div>
          )}
          {church.denomination && (
            <div className="flex gap-2 items-start">
              <span className="text-lg">🕊️</span>
              <div>
                <div className="text-xs text-gray-400 font-medium">Denomination</div>
                <div className="text-sm text-gray-800">{church.denomination}</div>
              </div>
            </div>
          )}
          {church.phone && (
            <div className="flex gap-2 items-start">
              <span className="text-lg">📞</span>
              <div>
                <div className="text-xs text-gray-400 font-medium">Phone</div>
                <div className="text-sm text-gray-800">{church.phone}</div>
              </div>
            </div>
          )}
          {church.email && (
            <div className="flex gap-2 items-start">
              <span className="text-lg">✉️</span>
              <div>
                <div className="text-xs text-gray-400 font-medium">Email</div>
                <div className="text-sm text-gray-800 break-all">{church.email}</div>
              </div>
            </div>
          )}
          {church.website && (
            <div className="flex gap-2 items-start">
              <span className="text-lg">🌐</span>
              <div>
                <div className="text-xs text-gray-400 font-medium">Website</div>
                <a href={church.website} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-600 hover:underline break-all">{church.website.replace(/^https?:\/\//, "")}</a>
              </div>
            </div>
          )}
        </div>

        {/* About */}
        {church.about && (
          <section>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">About</h2>
            <p className="text-gray-600 text-sm leading-relaxed whitespace-pre-line">{church.about}</p>
          </section>
        )}

        {/* Service schedule */}
        {church.serviceSchedules?.length > 0 && (
          <section>
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Service Schedule</h2>
            <div className="space-y-2">
              {church.serviceSchedules.map((s, i) => (
                <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-blue-50">
                  <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center text-sm font-bold text-blue-700">
                    {s.weekday != null ? weekdays[s.weekday] : "—"}
                  </div>
                  <div>
                    <div className="font-medium text-gray-800 text-sm">{s.name}</div>
                    {(s.startTime || s.endTime) && (
                      <div className="text-xs text-gray-500">{[s.startTime, s.endTime].filter(Boolean).join(" – ")}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Visitor CTA */}
        <section className="bg-gradient-to-br from-blue-600 to-indigo-700 rounded-2xl p-6 text-white text-center">
          <div className="text-2xl mb-2">🤝</div>
          <h2 className="font-bold text-lg mb-1">Planning to visit?</h2>
          <p className="text-white/80 text-sm mb-4">Register as a visitor and we'll know you're coming.</p>
          <a
            href={`/church/${church.slug}/visit`}
            className="inline-block px-6 py-2.5 rounded-xl bg-white text-blue-700 font-semibold text-sm hover:bg-blue-50 transition"
          >
            Register as a visitor
          </a>
        </section>

        {/* Footer */}
        <div className="text-center text-xs text-gray-400 pb-4">
          Powered by{" "}
          <a href="https://pax26.com" className="text-blue-500 hover:underline">Pax26 Church</a>
        </div>
      </div>
    </div>
  );
}
