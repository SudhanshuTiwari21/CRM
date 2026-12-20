/** Login is required unless DISABLE_AUTH is explicitly "true" for a demo. */
export function isAuthDisabled() {
  return process.env.DISABLE_AUTH === "true";
}
