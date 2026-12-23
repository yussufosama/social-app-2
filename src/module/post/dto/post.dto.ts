import { z } from "zod"

// Used to create and to update a post
export const post_schema = z.object({ content: z.string().trim().min(1).max(2000) })
