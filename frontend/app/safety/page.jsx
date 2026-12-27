import SiteHeader from "@/components/SiteHeader";

export const metadata = { title: "Safety and Rules | Bazaar@IITGN" };

const sections = [
  {
    title: "Before you agree",
    points: [
      "Look at every photo and ask about faults, age and missing parts.",
      "Check the seller's reviews on the item page.",
      "Keep the conversation in the Bazaar chat, so there is a record if something goes wrong.",
    ],
  },
  {
    title: "When you meet",
    points: [
      "Meet on campus, in a busy place and in daylight if you can.",
      "Test the item before paying. For a cycle, ride it. For electronics, switch them on.",
      "Pay only when you have the item in your hands. Do not send money in advance.",
      "Mark the deal as complete only after the exchange.",
    ],
  },
  {
    title: "Protect your account",
    points: [
      "Never share an OTP, UPI PIN or password. You do not need a UPI PIN to receive money.",
      "Do not open payment links or scan QR codes from someone who says they want to pay you.",
      "Your contact is shown only to the buyer after you both agree on a deal.",
    ],
  },
  {
    title: "What is not allowed",
    points: [
      "Anything illegal, unsafe, stolen or against institute rules.",
      "Fake photos, false prices, duplicate posts and spam.",
      "Threats, harassment or pretending to be someone else.",
    ],
  },
  {
    title: "If something goes wrong",
    points: [
      "Use Report Listing or Report Seller on the item page. The seller is not told who reported.",
      "Admins can hide items and suspend accounts. They cannot recover money or settle payments.",
      "If you are in danger, contact campus security or the police first.",
    ],
  },
];

export default function SafetyPage() {
  return (
    <div className="min-h-screen">
      <SiteHeader back="/home" title="Safety and rules" />
      <main className="mx-auto max-w-2xl px-4 pb-12 pt-6">
        <h1 className="text-3xl font-bold">Safety and rules</h1>
        <p className="mt-2 text-lg text-muted">
          Bazaar helps students find each other. It does not check items or handle payments, so
          please take a minute to read this.
        </p>
        <div className="mt-6 divide-y divide-line border-t border-line">
          {sections.map((section) => (
            <section key={section.title} className="py-6">
              <h2 className="text-xl font-bold">{section.title}</h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 marker:text-leaf">
                {section.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
