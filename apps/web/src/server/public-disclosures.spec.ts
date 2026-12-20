import { afterEach, describe, expect, it, vi } from "vitest";
import { getPublicDisclosures } from "./public-disclosures";

describe("public disclosures", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("hides blank notices and never publishes operational model configuration", () => {
    vi.stubEnv("AETHERTAROT_PUBLIC_ICP_NUMBER", "  ");
    vi.stubEnv("AETHERTAROT_PUBLIC_OPERATOR", "");
    vi.stubEnv("AETHERTAROT_PUBLIC_AI_DISCLOSURE", undefined);
    vi.stubEnv("AETHERTAROT_PUBLIC_PRIVACY_CONTACT", undefined);
    vi.stubEnv("AETHERTAROT_LLM_MODEL", "private-deployment-name");
    expect(getPublicDisclosures()).toEqual({
      icpNumber: null, operator: null, aiDisclosure: null, privacyContact: null,
    });
  });

  it("reads only the four explicit publication fields at request time", () => {
    vi.stubEnv("AETHERTAROT_PUBLIC_ICP_NUMBER", " test-only ");
    vi.stubEnv("AETHERTAROT_PUBLIC_OPERATOR", " operator ");
    vi.stubEnv("AETHERTAROT_PUBLIC_AI_DISCLOSURE", " service disclosure ");
    vi.stubEnv("AETHERTAROT_PUBLIC_PRIVACY_CONTACT", " contact ");
    expect(getPublicDisclosures()).toEqual({
      icpNumber: "test-only",
      operator: "operator",
      aiDisclosure: "service disclosure",
      privacyContact: "contact",
    });
  });
});
