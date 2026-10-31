import { z } from "zod";

export const enquiryExtractionSchema = z.object({
  items: z.array(z.object({
    mention: z.string().min(1).max(120),
    quantity: z.number().int().positive().max(100000),
    unit: z.string().max(32).nullable().optional(),
  })).max(30),
  delivery_request: z.string().max(240).nullable().optional(),
  language: z.string().max(40).default("English"),
  uncertainties: z.array(z.string().max(240)).max(20).default([]),
});

export type EnquiryExtraction = z.infer<typeof enquiryExtractionSchema>;
