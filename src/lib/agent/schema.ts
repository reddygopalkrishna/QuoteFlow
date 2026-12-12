import { z } from "zod";

export const extractionSchema = z.object({
  items: z.array(z.object({
    mention: z.string().trim().min(1).max(200),
    quantity: z.number().int().min(1).max(100000).nullable(),
    unit: z.string().max(32).nullable(),
  })).max(30),
});

export type Extraction = z.infer<typeof extractionSchema>;
