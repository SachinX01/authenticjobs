// India recovery plan (Phases 6 and 18). Urgent money steps come first,
// then steps to cut contact and protect identity. Sources: RBI and Delhi
// Police guidance on prompt bank contact and the 1930 helpline, UIDAI
// guidance on Aadhaar biometric lock and authentication history, and the
// RBI circular on one free credit report a year from each credit bureau.
export const incidents = [
  "Paid money",
  "Shared documents",
  "Clicked a suspicious link",
  "Disclosed credentials",
  "Received a suspicious offer only",
  "Received money and was asked to send some back",
];
export const sources = {
  uidai: "https://myaadhaar.uidai.gov.in/",
  rbiCredit: "https://www.rbi.org.in/Scripts/BS_CircularIndexDisplay.aspx?Id=10590",
};
// [incident indexes, step]. An empty index list applies to every plan.
const steps: [number[], string][] = [
  [
    [0],
    "Contact your bank or payment provider immediately using its official app or number. Ask about securing the account and stopping the transfer.",
  ],
  [
    [0, 5],
    "Call India’s financial cyber fraud helpline 1930 now. Report the incident at cybercrime.gov.in.",
  ],
  [
    [3],
    "From a trusted device, change disclosed or reused passwords through official services. Sign out other sessions and enable two-step verification. Contact the provider immediately for exposed payment credentials.",
  ],
  [
    [0, 1, 2, 3, 5],
    "Stop replying and block the contact on every channel: WhatsApp, Telegram, SMS, email and LinkedIn. Do not open further links or tell them you suspect a scam.",
  ],
  [
    [5],
    "Do not spend, withdraw or forward money from an unexpected cheque or transfer, even if asked to return part as a “refund” or for equipment. Tell your bank and let it handle any return.",
  ],
  [
    [2],
    "Stop using the link. Close the page, check downloads and run a trusted security scan.",
  ],
  [
    [1],
    "Aadhaar shared: lock your biometrics and check the authentication history in myAadhaar or the official Aadhaar app. Report unfamiliar use to UIDAI.",
  ],
  [
    [1],
    "PAN or bank details shared: tell your bank. Get your free annual credit report from a credit bureau and check for loans or cards you did not open.",
  ],
  [
    [0, 1, 2, 3, 5],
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
        .filter(([ids]) => !ids.length || ids.some((id) => selected.includes(id)))
        .map(([, step]) => step)
    : [];
}
