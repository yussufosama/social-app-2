import { z } from "zod"

// Used to create and to update a comment
export const comment_schema = z.object({ content: z.string().trim().min(1).max(500) })
