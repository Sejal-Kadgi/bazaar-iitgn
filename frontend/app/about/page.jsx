import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import { CATEGORIES } from "@/lib/constants";

export const metadata = { title: "About | Bazaar@IITGN" };

const steps = [
  ["Find it", "Search or pick a category. You can look around without an account."],
  ["Agree on a price", "Send an offer or ask in the chat. The seller can accept or suggest a price."],
  ["Meet and swap", "Meet on campus, check the item and pay. Then the seller marks the deal complete."],
];

const reasons = [
  ["Only IITGN", "Everyone who sells or buys logs in with an IITGN account."],
  ["Private until you agree", "A seller's contact is shown only to the buyer after a deal."],
  ["Trust you can see", "Reviews and completed deals show how a seller has treated others."],
  ["Someone to ask for help", "Report an item or a person, and an admin will check it."],
];

export default function AboutPage() {
  return (
    <div className="min-h-screen">
      <SiteHeader back="/home" title="About" />
      <main className="mx-auto max-w-3xl px-4 pb-12 pt-6">
        <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">
          A second-hand market for IIT Gandhinagar
        </h1>
        <p className="mt-3 text-lg text-muted">
          Every semester someone needs a cycle, a calculator or a lab coat, and someone else has one
          they no longer use. Bazaar@IITGN brings them together, so students save money and good
          things stay in use.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/home" className="btn btn-primary">
            See items for sale
          </Link>
          <Link href="/sell" className="btn btn-quiet">
            Sell an item
          </Link>
        </div>

        <h2 className="mt-12 text-2xl font-bold">How it works</h2>
        <ol className="mt-4 divide-y divide-line border-y border-line">
          {steps.map(([title, text], index) => (
            <li key={title} className="flex gap-4 py-4">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-marigold font-bold"
              >
                {index + 1}
              </span>
              <div>
                <h3 className="font-bold">{title}</h3>
                <p className="text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ol>

        <h2 className="mt-12 text-2xl font-bold">Why use it</h2>
        <dl className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {reasons.map(([title, text]) => (
            <div key={title}>
              <dt className="font-bold">{title}</dt>
              <dd className="text-muted">{text}</dd>
            </div>
          ))}
        </dl>

        <h2 className="mt-12 text-2xl font-bold">What people sell</h2>
        <ul className="mt-4 flex flex-wrap gap-2">
          {CATEGORIES.map((category) => (
            <li key={category}>
              <Link
                href={`/home?category=${encodeURIComponent(category)}`}
                className="btn btn-quiet rounded-full"
              >
                {category}
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-10">
          Please read the{" "}
          <Link href="/safety" className="link">
            safety tips and rules
          </Link>{" "}
          before your first deal.
        </p>
      </main>
    </div>
  );
}
