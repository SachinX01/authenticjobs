export const incidents = [
  "Paid money",
  "Shared documents",
  "Clicked a suspicious link",
  "Disclosed credentials",
  "Received a suspicious offer only",
];
const steps: [number[], string][] = [
  [
    [0],
    "Contact your bank or payment provider immediately using its official app or number. Ask about securing the account and stopping the transfer.",
  ],
  [
    [0],
    "Call India’s financial cyber fraud helpline 1930 now. Report the incident at cybercrime.gov.in.",
  ],
  [
    [2],
    "Stop using the link. Close the page, check downloads and run a trusted security scan.",
  ],
  [
    [3],
    "From a trusted device, change disclosed or reused passwords through official services. Sign out other sessions and enable two-step verification. Contact the provider immediately for exposed payment credentials.",
  ],
  [
    [1],
    "Contact the document issuer through its official site. Ask about safeguards and monitor for identity misuse.",
  ],
  [
    [0, 1, 2, 3],
    "Review account activity and report unfamiliar changes or transactions to the provider.",
  ],
  [
    [4],
    "Pause contact and payments. Verify the role through the employer’s published careers channel.",
  ],
  [
    [],
    "Keep original messages, dates and receipts separately. Avoid sharing evidence publicly.",
  ],
  [[], "Ask a trusted adult or placement officer for support if needed."],
];
export function plan(selected: number[]) {
  return selected.length
    ? steps
        .filter(
          ([ids]) => !ids.length || ids.some((id) => selected.includes(id)),
        )
        .map(([, step]) => step)
    : [];
}
