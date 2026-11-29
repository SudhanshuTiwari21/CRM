/**
 * Local sanity check: sign + verify a FlightByte-style webhook body.
 * Does not call the network.
 */
import { Webhook } from "flightbyte";

const secret = "whsec_test_local_verify_only";
const body = JSON.stringify({
  id: "evt_test_local",
  type: "subscription.test",
  createdAt: new Date().toISOString(),
  subscriptionId: "sub_test",
  flightKey: "6E234:2099-01-01@DEL-BOM",
  changes: [],
  metadata: { publicRef: "FWT-TEST" },
});

const signature = await Webhook.sign(body, secret);
await Webhook.verify(body, signature, secret);
const event = await Webhook.constructEvent(body, signature, secret);

if (event.id !== "evt_test_local") {
  console.error("Unexpected event", event);
  process.exit(1);
}

console.log("OK: FlightByte webhook sign/verify works");
console.log("  signature:", signature.slice(0, 24) + "…");
console.log("  event.type:", event.type);
