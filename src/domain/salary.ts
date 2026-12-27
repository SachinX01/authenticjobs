// Pay and experience normalization (Phase 15). Amounts stay as advertised;
// this only converts them to comparable annual and monthly INR figures.
export interface Pay {
  text: string;
  minAnnual: number;
  maxAnnual: number;
  period: "month" | "year";
  incentives: boolean;
}
const LAKH = 100000;
export const benchmarkSource =
  "https://www.foundit.in/career-advice/wp-content/uploads/2025/11/foundit-Insights-Tracker-Oct25-Trends.pdf#page=24";

// Historical national averages, never an input to the risk policy.
export function benchmarkPay(
  role: string,
  exp: Experience | undefined,
  pay?: Pay,
) {
  if (!pay || !exp || /intern|apprentice|trainee/i.test(role)) return;
  const software =
    /\b(software (?:engineer|developer)|sde|full[- ]stack developer)\b/i.test(
      role,
    );
  const analytics = /\b(data analyst|analytics analyst)\b/i.test(role);
  if (!software && !analytics) return;
  const max = exp.max ?? exp.min;
  const junior = max <= 3;
  if (max < exp.min || (!junior && (exp.min < 4 || max > 6))) return;
  const [low, high] = software
    ? junior
      ? [5.02, 9.23]
      : [12.23, 20.26]
    : junior
      ? [3.74, 7.08]
      : [11.36, 17.83];
  return {
    sourced:
      "₹" +
      low +
      "–" +
      high +
      " LPA · " +
      (software ? "Computer software" : "Analytics") +
      (junior ? " · 0–3 years" : " · 4–6 years"),
    result:
      pay.minAnnual / LAKH > high
        ? "Above range"
        : pay.maxAnnual / LAKH < low
          ? "Below range"
          : "Overlaps range",
    note: "India-wide industry averages in lakh per annum, based on the stated experience minimum. City, incentives and take-home pay can differ. This does not affect the verdict.",
    benchmark: true,
  };
}
const num = (s: string) => Number(s.replace(/,/g, ""));
const unitValue = (n: number, unit: string) =>
  /^(?:l|lakh|lakhs|lac|lacs|lpa)$/i.test(unit)
    ? n * LAKH
    : /^(?:k|thousand)$/i.test(unit)
      ? n * 1000
      : /^(?:cr|crore)$/i.test(unit)
        ? n * 100 * LAKH
        : n;

// Finds the first salary statement with an amount. Returns undefined when
// the posting does not state pay, which the report shows as Undisclosed.
export function parsePay(text: string): Pay | undefined {
  const re =
    /(?:₹|rs\.?|inr)?\s*(\d+(?:[.,]\d+)*)\s*(?:(k|thousand|lpa|lakhs?|lacs?|l|crore|cr)\b)?\s*(?:(?:-|–|to)\s*(?:₹|rs\.?|inr)?\s*(\d+(?:[.,]\d+)*)\s*(?:(k|thousand|lpa|lakhs?|lacs?|l|crore|cr)\b)?)?\s*(?:(lpa|per annum|p\.?a\.?|a year|per year|annually|\/\s*(?:year|yr|annum)|per month|a month|\/\s*(?:month|mo)|monthly|pm)\b)?/gi;
  for (const m of text.matchAll(re)) {
    const [whole, a, ua, b, ub, per] = m;
    const before = text.slice(Math.max(0, m.index - 40), m.index).toLowerCase();
    const context =
      /salary|ctc|stipend|pay|package|compensation|earn|income|₹|\brs\b|inr|lpa/.test(
        before + whole.toLowerCase(),
      );
    const unit = ua || ub || "";
    if (!context || (!unit && !per && !/₹|rs|inr/i.test(whole))) continue;
    // Payment demands are not salary: "pay ₹500", "registration fee of Rs 2000".
    if (
      /fee|deposit|charge|refund/.test(before.split(/[;\n.!?]/).pop()!) ||
      /^\s*(?:(?:registration|joining|training|interview|security|processing) )?(?:fee|deposit|charge|via upi)\b/i.test(
        text.slice(m.index + whole.length),
      )
    )
      continue;
    if (
      !per &&
      /\b(?:pay|transfer|send|remit)\s*(?:a |an |the |of |only )*$/.test(before)
    )
      continue;
    let lo = unitValue(num(a), ua || ub || "");
    let hi = b ? unitValue(num(b), ub || ua || "") : lo;
    if (!Number.isFinite(hi) || !lo || !hi || hi < lo) continue;
    const lpa =
      /lpa/i.test(unit + (per ?? "")) ||
      /^(?:l|lakh|lakhs|lac|lacs|cr|crore)$/i.test(unit);
    const monthly = /month|mo\b|pm/i.test(per ?? "");
    const period = monthly
      ? "month"
      : lpa || /annum|year|yr|p\.?a/i.test(per ?? "")
        ? "year"
        : lo < 2 * LAKH
          ? "month"
          : "year";
    if (period === "month") {
      lo *= 12;
      hi *= 12;
    }
    return {
      text: whole.trim(),
      minAnnual: Math.round(lo),
      maxAnnual: Math.round(hi),
      period,
      incentives: /incentive|commission|bonus|variable/i.test(
        text.slice(m.index, m.index + whole.length + 60),
      ),
    };
  }
  return undefined;
}

const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
const lakh = (n: number) =>
  (n / LAKH)
    .toFixed(n % LAKH ? (n % (LAKH / 10) ? 2 : 1) : 0)
    .replace(/\.0+$/, "");
export function describePay(p: Pay) {
  const range = (a: number, b: number, f: (n: number) => string) =>
    a === b ? f(a) : f(a) + "–" + f(b);
  return (
    range(p.minAnnual, p.maxAnnual, lakh) +
    " lakh a year (" +
    range(p.minAnnual / 12, p.maxAnnual / 12, inr) +
    " a month)" +
    (p.incentives ? " plus incentives" : "")
  );
}

export interface Experience {
  min: number;
  max?: number;
  text: string;
}
export function parseExperience(text: string): Experience | undefined {
  const range = text.match(
    /\b(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\s*(?:\+\s*)?(?:years?|yrs?)\b/i,
  );
  if (range)
    return {
      min: +range[1],
      max: +range[2],
      text: range[1] + "–" + range[2] + " years",
    };
  const plus =
    text.match(
      /\b(\d{1,2})\s*\+?\s*(?:years?|yrs?)(?:\s+of)?\s+(?:experience|exp)\b/i,
    ) ??
    text.match(
      /\b(?:experience|exp)\s*[:=-]?\s*(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b/i,
    );
  if (plus) return { min: +plus[1], text: plus[1] + "+ years" };
  const months = text.match(/\b(\d{1,2})\s*months?\s+(?:of\s+)?experience\b/i);
  if (months) return { min: +months[1] / 12, text: months[1] + " months" };
  if (/\bfreshers?\b|\bno experience (?:required|needed)\b/i.test(text))
    return { min: 0, max: 0, text: "Freshers" };
  return undefined;
}
// True when two experience statements overlap.
export function experienceOverlaps(a: Experience, b: Experience) {
  const aMax = a.max ?? 99;
  const bMax = b.max ?? 99;
  return a.min <= bMax && b.min <= aMax;
}
