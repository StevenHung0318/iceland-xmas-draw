import { fail, json } from "@/lib/http";
import { resetEvent } from "@/lib/service";
import { resetTripForTests } from "@/lib/trip-service";

export async function POST() {
  try {
    await resetTripForTests();
    return json(await resetEvent());
  } catch (error) {
    return fail(error);
  }
}
