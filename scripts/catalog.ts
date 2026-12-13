// Prints the ids of Tab's Stripe catalog (meter and prices) as JSON, creating them if missing.
// Set the output as TAB_CATALOG in the deployment so a cold start skips the lookup.
//   npx tsx scripts/catalog.ts
import "dotenv/config";
import { getCatalog } from "../src/stripe.js";

console.log(JSON.stringify(await getCatalog()));
