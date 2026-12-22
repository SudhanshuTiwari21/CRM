/** Public DMC marketplace accounts are not open. Private bid links do not need a login. */

export const DMC_SESSION_COOKIE = "dmc_marketplace_session";

const CLOSED = "Public marketplace sign-in is not open. Use the private bid link from your email.";

export async function requestDmcOtp(_emailRaw: string) {
  throw new Error(CLOSED);
}

export async function verifyDmcOtp(_params: {
  email: string;
  code: string;
  name?: string;
  companyName?: string;
  phone?: string;
  countries?: { code?: string; name?: string }[];
}) {
  throw new Error(CLOSED);
}

export async function setDmcSessionCookie(_sessionToken: string, _expiresAt: Date) {
  return;
}

export async function clearDmcSessionCookie() {
  return;
}

export async function getDmcSessionAccount() {
  return null;
}

export async function updateDmcAccountProfile(
  _accountId: string,
  _input: {
    name?: string;
    companyName?: string | null;
    phone?: string | null;
    countries?: { code?: string; name?: string }[];
  }
) {
  throw new Error(CLOSED);
}

export async function logoutDmcAccount() {
  return;
}
