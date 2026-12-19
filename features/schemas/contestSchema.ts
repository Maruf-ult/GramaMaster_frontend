import z from "zod";

export const contestSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters.")
    .max(150, "Title cannot exceed 150 characters."),

  description: z
    .string()
    .trim()
    .min(10, "Description must be at least 10 characters.")
    .max(2000, "Description cannot exceed 2000 characters."),

  curriculumId: z.string().min(1, "Please select a curriculum."),

  contestType: z.enum(["Global", "Local"]),

  startAt: z.string().min(1, "Start date is required."),

  endAt: z.string().min(1, "End date is required."),

  durationMinutes: z
    .number({ message: "Duration is required." })
    .min(10, "Minimum duration is 10 minutes.")
    .max(300, "Maximum duration is 300 minutes."),

  teamId: z.string().optional(),
});

export type ContestForm = z.infer<typeof contestSchema>;
