import type { Response } from "express"

interface ISuccess {
    res: Response
    message?: string
    status?: number
    data?: unknown
}

export const success_response = ({ res, message = "Done", status = 200, data }: ISuccess) => {
    res.status(status).json({ message, data })
}
