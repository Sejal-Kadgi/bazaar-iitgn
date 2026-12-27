import Link from "next/link";
import { ArrowLeft, ShoppingBag } from "lucide-react";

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
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-50 bg-white border-b border-slate-200">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between gap-4">
          <Link href="/home" className="flex items-center gap-3 text-xl font-bold text-slate-900">
            <ShoppingBag className="w-7 h-7 text-blue-600" />
            <span>Bazaar@IITGN</span>
          </Link>
          <Link
            href="/home"
            className="flex items-center gap-2 text-slate-600 hover:text-blue-600 font-medium"
          >
            <ArrowLeft className="w-5 h-5" />
            Home
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold text-slate-900">Safety and Rules</h1>
        <p className="text-slate-600 mt-2">
          Bazaar helps students find each other. It does not check items or handle payments, so
          please take a minute to read this.
        </p>

        <div className="space-y-5 mt-6">
          {sections.map((section) => (
            <section
              key={section.title}
              className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6"
            >
              <h2 className="text-xl font-bold text-slate-900">{section.title}</h2>
              <ul className="list-disc pl-5 mt-3 space-y-2 text-slate-700">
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
