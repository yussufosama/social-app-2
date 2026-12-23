import { z } from "zod"

const email = z.string().trim().toLowerCase().pipe(z.email())
const code = z.string().regex(/^\d{6}$/, "Code must be 6 digits")
// bcrypt only reads the first 72 bytes, so longer passwords are refused
export const new_password = z.string().min(8).refine((value) => Buffer.byteLength(value) <= 72, "Password is too long")

export const signup_schema = z.object({
    name: z.string().trim().min(2).max(50),
    email,
    password: new_password,
    confirm_password: z.string(),
}).refine((data) => data.password === data.confirm_password, {
    message: "Passwords do not match",
    path: ["confirm_password"],
})

export const login_schema = z.object({ email, password: z.string().min(1) })
export const email_schema = z.object({ email })
export const verify_schema = z.object({ email, code })
export const reset_schema = z.object({ email, code, new_password })
export const refresh_schema = z.object({ refresh_token: z.string().min(1) })
export const google_schema = z.object({ id_token: z.string().min(1) })

export type signup_dto = z.infer<typeof signup_schema>
export type login_dto = z.infer<typeof login_schema>
export type verify_dto = z.infer<typeof verify_schema>
export type reset_dto = z.infer<typeof reset_schema>
