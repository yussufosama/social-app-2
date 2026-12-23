import type { NextFunction, Request, Response } from "express"
import { z, type ZodType } from "zod"
import { bad_request_error } from "../exception/error.exception"

export const parse = <T>(schema: ZodType<T>, value: unknown): T => {
    let result = schema.safeParse(value)
    if (!result.success) {
        let details = result.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
        }))
        throw new bad_request_error("Validation error", details)
    }
    return result.data
}

export const validate_body = (schema: ZodType) => {
    return (req: Request, _res: Response, next: NextFunction) => {
        // Keep the cleaned data: trimmed, lowercased, and without unknown fields
        req.body = parse(schema, req.body)
        next()
    }
}

const id_schema = z.object({ id: z.string().regex(/^[a-f\d]{24}$/i, "Not a valid id") })

export const validate_id = (req: Request, _res: Response, next: NextFunction) => {
    parse(id_schema, req.params)
    next()
}
