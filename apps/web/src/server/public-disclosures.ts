// Public display values only. Operational model names and service credentials
// are never a substitute for verified public notices.
export function getPublicDisclosures() {
  return {
    icpNumber: process.env.AETHERTAROT_PUBLIC_ICP_NUMBER?.trim() || null,
    operator: process.env.AETHERTAROT_PUBLIC_OPERATOR?.trim() || null,
    aiDisclosure: process.env.AETHERTAROT_PUBLIC_AI_DISCLOSURE?.trim() || null,
    privacyContact: process.env.AETHERTAROT_PUBLIC_PRIVACY_CONTACT?.trim() || null,
  };
}
