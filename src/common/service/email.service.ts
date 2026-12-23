import nodemailer from "nodemailer"
import { env } from "../../config/env.service"
import type { otp_purpose } from "./otp.service"

export type send_code = (data: { to: string; code: string; purpose: otp_purpose }) => Promise<void>

const has_email = Boolean(env.email_user && env.email_pass)

const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: env.email_user, pass: env.email_pass },
})

const subjects: Record<otp_purpose, string> = {
    verify: "Verify your email",
    reset: "Reset your password",
}

export const send_code_email: send_code = async ({ to, code, purpose }) => {
    if (!has_email) {
        console.log(`[dev] ${purpose} code for ${to}: ${code}`)
        return
    }
    await transporter.sendMail({
        from: env.email_user,
        to,
        subject: subjects[purpose],
        text: `Your code is ${code}. It works for 10 minutes. If you did not ask for it, ignore this email.`,
    })
}
