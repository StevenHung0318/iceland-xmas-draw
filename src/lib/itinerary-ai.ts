import { generateText, gateway, Output } from "ai";
import { z } from "zod";

import { ITINERARY_MODELS, modelDaysToDrafts, readItineraryText, type ImportDayDraft } from "./itinerary-import";

const itemSchema = z.object({
  title: z.string(),
  time: z.string().nullable(),
  note: z.string().nullable(),
  uncertain: z.boolean().optional(),
});

export const itineraryModelSchema = z.object({
  days: z.array(
    z.object({
      date: z.string(),
      city: z.string().nullable(),
      stayName: z.string().nullable(),
      stayAddress: z.string().nullable(),
      stayTime: z.string().nullable(),
      uncertain: z.boolean().optional(),
      activities: z.array(itemSchema),
      transport: z.array(itemSchema),
    }),
  ),
});

export async function callItineraryModel(model: string, prompt: string, signal?: AbortSignal): Promise<unknown> {
  const { output } = await generateText({
    model: gateway(model),
    output: Output.object({ schema: itineraryModelSchema }),
    prompt,
    maxRetries: 0,
    abortSignal: signal,
    maxOutputTokens: 4000,
  });
  if (!output) throw new Error("parse");
  return output;
}

export async function draftItinerary(text: string, dates: readonly string[], signal?: AbortSignal): Promise<ImportDayDraft[]> {
  return readItineraryText(text, dates, (model, prompt) => callItineraryModel(model, prompt, signal));
}

export { ITINERARY_MODELS, modelDaysToDrafts };
