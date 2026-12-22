import { z } from "zod";
export const summarizeResultsOutputSchema = z.object({ message: z.string().min(1) });
export const researchOutputSchema = z.object({ findings: z.array(z.string()).min(1) });
