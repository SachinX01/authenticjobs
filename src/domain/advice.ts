import guidance from "../data/guidance.json";
export const options = Object.keys(
  guidance.requests,
) as (keyof typeof guidance.requests)[];
export function advise(
  request: (typeof options)[number],
  stage: string,
  verified: boolean,
) {
  const early = !["Offer", "Onboarding"].includes(stage);
  return [
    guidance.requests[request],
    early && [options[3], options[4]].includes(request)
      ? "This is early in recruitment. Wait for a formal offer and confirm why this is needed."
      : "",
    verified
      ? "Confirm this specific request with the official HR or exam office."
      : "Find the organisation’s official website independently. Use its published contact details, not the sender’s link.",
  ].filter(Boolean);
}
