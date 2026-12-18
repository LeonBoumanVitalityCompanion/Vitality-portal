import nodemailer from 'nodemailer'

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: parseInt(process.env.EMAIL_PORT || '587'),
  secure: false, // false for 587 (STARTTLS)
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
})

export async function sendMail({ to, subject, html, attachments, bcc }: { to: string, subject: string, html: string, attachments?: any[], bcc?: string }) {
  const info = await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to,
    bcc,
    subject,
    html,
    attachments
  })
  
  return info
}
