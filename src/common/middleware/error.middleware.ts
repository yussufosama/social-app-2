import type { NextFunction, Request, Response } from "express"
import { app_error, not_found_error } from "../exception/error.exception"

export const route_not_found = (req: Request) => {
    throw new not_found_error(`No route for ${req.method} ${req.path}`)
}

export const global_error_handler = (err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
        return next(err)
    }
    if (err instanceof app_error) {
        res.status(err.status).json({ message: err.message, details: err.details })
        return
    }
    // Errors from express.json(), such as broken JSON or a body that is too big
    let status = (err as { status?: unknown } | null)?.status
    if (typeof status === "number" && status >= 400 && status < 500) {
        res.status(status).json({ message: "The request could not be read" })
        return
    }
    // Unknown error: full details in our log only, not in the response
    console.error(err)
    res.status(500).json({ message: "Something went wrong" })
}
