// Personalized next actions (Phase 18). Ranked by what the user has already
// shared, the strongest unresolved risks and their hiring stage.
import type { DeepScanReport } from "./report";
import { plan } from "./recovery";

export type UserStage = "not applied" | "applied" | "interview" | "offer" | "onboarding";
export const userStages: UserStage[] = ["not applied", "applied", "interview", "offer", "onboarding"];
export interface Situation {
  stage: UserStage;
  paid: boolean;
  documents: boolean;
  link: boolean;
  credentials: boolean;
  receivedMoney: boolean;
}
export const noSituation: Situation = {
  stage: "not applied",
  paid: false,
  documents: false,
  link: false,
  credentials: false,
  receivedMoney: false,
};
export interface Action {
  id: string;
  kind: "recovery" | "risk" | "verify" | "quick" | "prevent";
  title: string;
  detail: string;
  target?: "recovery" | "quick" | "careers";
  incidents?: number[];
  refs: string[];
}

// Incident indexes used by the recovery plan.
export function incidentsFor(s: Situation) {
  return [
    s.paid && 0,
    s.documents && 1,
    s.link && 2,
    s.credentials && 3,
    s.receivedMoney && 5,
  ].filter((x): x is number => x !== false);
}

export function rankActions(r: DeepScanReport, s: Situation, limit = 5): Action[] {
  const out: Action[] = [];
  const add = (a: Action) => {
    if (!out.some((x) => x.id === a.id)) out.push(a);
  };
  const has = (id: string) => r.observations.some((o) => o.id === id && o.kind === "concern");

  // 1. Recovery comes first once anything has been paid or shared.
  const incidents = incidentsFor(s);
  if (incidents.length)
    add({
      id: "recovery",
      kind: "recovery",
      title: s.paid || s.receivedMoney ? "Act on the payment now" : "Protect your accounts and identity now",
      detail: plan(incidents)[0],
      target: "recovery",
      incidents,
      refs: [],
    });

  // 2. Strongest unresolved risks, skipping those recovery already covers.
  if (has("rule:secret") && !s.credentials)
    add({ id: "risk:secret", kind: "risk", title: "Do not share any OTP, PIN or password", detail: "No genuine employer needs them. Stop and contact the service directly.", refs: ["rule:secret"] });
  if (has("rule:fee") && !s.paid)
    add({ id: "risk:fee", kind: "risk", title: "Do not pay the fee", detail: r.facts.feePolicy ? r.facts.feePolicy.text : "Check the employer’s published recruitment policy before paying anything.", target: "quick", refs: ["rule:fee"] });
  if (has("rule:documents") && !s.documents)
    add({ id: "risk:documents", kind: "risk", title: "Hold your Aadhaar, PAN and bank details", detail: "Share them only after a written offer, through the employer’s HR portal.", target: "quick", refs: ["rule:documents"] });
  const contact = r.observations.find((o) => o.section === "contact" && o.kind === "concern" && o.origin !== "simulated");
  if (contact)
    add({ id: "risk:contact", kind: "risk", title: "Reply only through the employer’s official channel", detail: contact.nextAction ?? "Do not reply to this address.", target: r.employer ? "careers" : undefined, refs: [contact.id] });
  const conflict = r.observations.find((o) => o.kind === "conflict" && o.origin === "live");
  if (conflict)
    add({ id: "risk:conflict", kind: "risk", title: "Confirm the conflicting details", detail: "Sources disagree. Check the employer’s website directly before replying.", refs: [conflict.id] });

  // 3. Verification suited to the hiring stage.
  const careers = r.employer?.careersUrl ? "careers" : undefined;
  const byStage: Record<UserStage, Action> = {
    "not applied": { id: "verify:apply", kind: "verify", title: "Apply through the official careers page", detail: careers ? "Search the employer’s careers page for this role instead of replying to the message." : "Find the employer’s careers page through a search you start yourself.", target: careers, refs: ["research:careers"] },
    applied: { id: "verify:applied", kind: "verify", title: "Check your application on the careers portal", detail: "Confirm the application exists in the employer’s own portal or account.", target: careers, refs: ["research:careers"] },
    interview: { id: "verify:interview", kind: "verify", title: "Confirm the interview with official HR", detail: "Use contact details from the employer’s website, not the message, to confirm the date and interviewer.", target: careers, refs: [] },
    offer: { id: "verify:offer", kind: "verify", title: "Validate the offer before accepting", detail: r.facts.offerValidation ?? "Ask the employer’s HR team, through its official website, to confirm the offer letter.", target: careers, refs: [] },
    onboarding: { id: "verify:onboarding", kind: "verify", title: "Use only the official onboarding portal", detail: "Upload documents only through the employer’s HR system, never by chat or personal email.", target: careers, refs: [] },
  };
  add(byStage[s.stage]);

  // 4. Quick Check for any payment or document request.
  if ((has("rule:fee") || has("rule:documents")) && !out.some((a) => a.target === "quick"))
    add({ id: "quick", kind: "quick", title: "Run the Before You Pay / Share check", detail: "Get stage-specific guidance for this request.", target: "quick", refs: [] });

  // 5. Prevention when nothing urgent remains.
  if (out.length < 3)
    add({ id: "prevent", kind: "prevent", title: "Keep the prevention steps in mind", detail: "Never pay to get a job, never share codes, and apply only through official channels.", refs: [] });
  return out.slice(0, limit);
}
