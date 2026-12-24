import type { PaymentConfigSummary } from '@/types/api';

const DEFAULT_METHODS = ['BKASH', 'NAGAD', 'ROCKET', 'OTHER_MFS', 'BANK'];

type MethodsConfig = Pick<PaymentConfigSummary, 'methods'> | null | undefined;

/** Methods the event accepts; the full list only when the organizer configured none. */
export function paymentMethodOptions(config: MethodsConfig): string[] {
  const enabled = (config?.methods ?? [])
    .filter((method) => method.isEnabled !== false)
    .map((method) => method.method);
  return enabled.length > 0 ? enabled : DEFAULT_METHODS;
}

/** Keep a previously chosen method only while the event still accepts it. */
export function resolvePaymentMethod(config: MethodsConfig, preferred?: string | null): string {
  const options = paymentMethodOptions(config);
  return preferred && options.includes(preferred) ? preferred : options[0];
}

/** Mirrors the backend rule: 4–64 letters or digits once separators are removed. */
export function isValidTransactionId(value: string): boolean {
  const normalized = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return value.trim().length <= 80 && normalized.length >= 4 && normalized.length <= 64;
}

/**
 * `reference` is what lets the backend reject a transaction ID that was already
 * used, so it is always sent. `paymentInfo` is always sent too: the backend
 * needs it when no receiver account is configured for the event. It repeats the
 * transaction ID because the web payments list shows only this text.
 */
export function buildPaymentPayload(
  payment: {
    method: string;
    reference: string;
    paymentInfo: string;
    proof: { mediaId: string } | null;
  },
  feeAmount: string | number,
) {
  const reference = payment.reference.trim();
  const note = payment.paymentInfo.trim();
  return {
    method: payment.method,
    amount: Number(feeAmount),
    reference,
    paymentInfo: note.includes(reference) ? note : `TrxID ${reference}\n${note}`.trim(),
    ...(payment.proof?.mediaId ? { proofMediaId: payment.proof.mediaId } : {}),
  };
}

/** Transaction ID plus the participant's note, for staff and history views. */
export function paymentNoteText(
  submission:
    | {
        paymentInfo?: string | null;
        note?: string | null;
        reference?: string | null;
        referenceRaw?: string | null;
        referenceNormalized?: string | null;
      }
    | null
    | undefined,
): string | null {
  if (!submission) return null;
  const note = submission.paymentInfo ?? submission.note ?? null;
  // Older free-text submissions carry a server-generated MANUAL… placeholder.
  const generated = /^MANUAL[A-Z0-9]{12}$/.test(submission.referenceNormalized ?? '');
  const reference = generated
    ? null
    : (submission.referenceRaw ?? submission.reference ?? submission.referenceNormalized ?? null);
  if (!reference) return note;
  if (!note || note.includes(reference)) return note ?? `TrxID ${reference}`;
  return `TrxID ${reference}\n${note}`;
}
