import { generateText, gateway, Output } from "ai";
import { z } from "zod";

import { ITINERARY_MODELS, modelDaysToDrafts, readItinerarySources, type ImportDayDraft } from "./itinerary-import";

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

export async function callItineraryModel(
  model: string,
  prompt: string,
  signal?: AbortSignal,
  images: readonly Uint8Array[] = [],
): Promise<unknown> {
  const content: Array<{ type: "text"; text: string } | { type: "file"; mediaType: string; data: Uint8Array }> = [
    { type: "text", text: prompt },
  ];
  for (const data of images) content.push({ type: "file", mediaType: "image/jpeg", data });
  const { output } = await generateText({
    model: gateway(model),
    output: Output.object({ schema: itineraryModelSchema }),
    messages: [{ role: "user", content }],
    maxRetries: 0,
    abortSignal: signal,
    maxOutputTokens: 4000,
  });
  if (!output) throw new Error("parse");
  return output;
}

export async function draftItinerary(
  text: string,
  dates: readonly string[],
  signal?: AbortSignal,
  images: readonly Uint8Array[] = [],
): Promise<{ days: ImportDayDraft[]; missed: number[] }> {
  return readItinerarySources(text, dates, images.length, (model, prompt, imageIndex) => {
    const image = imageIndex == null ? undefined : images[imageIndex];
    return callItineraryModel(model, prompt, signal, image ? [image] : []);
  });
}

export { ITINERARY_MODELS, modelDaysToDrafts };
