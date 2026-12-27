// Keep scanner extraction and exact server validation on the same grammar.
export const paymentPattern = /\b[\w.-]{2,64}@[a-z]{2,30}\b(?!\.[a-z])/gi;
export function isPaymentAddress(value: string) {
  return /^[a-z0-9]/i.test(value) && value.match(paymentPattern)?.[0] === value;
}
