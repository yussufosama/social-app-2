import { z } from "zod"
import { new_password } from "../../auth/dto/auth.dto"

export const profile_schema = z.object({
    name: z.string().trim().min(2).max(50).optional(),
    bio: z.string().trim().max(160).optional(),
}).refine((data) => data.name !== undefined || data.bio !== undefined, "Send name or bio")

export const settings_schema = z.object({ is_private: z.boolean() })

export const password_schema = z.object({ old_password: z.string().min(1), new_password })

// Values in the URL are always text, so coerce turns them into numbers
export const page_schema = z.object({
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
})

export const search_schema = page_schema.extend({ q: z.string().trim().min(2).max(50) })

export type profile_dto = z.infer<typeof profile_schema>
export type password_dto = z.infer<typeof password_schema>
export type search_dto = z.infer<typeof search_schema>
