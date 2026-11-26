import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env';

let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  if (transporter) return transporter;
  if (!env.smtp.host || !env.smtp.user || !env.smtp.pass) {
    return null;
  }
  transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.port === 465,
    auth: {
      user: env.smtp.user,
      pass: env.smtp.pass,
    },
  });
  return transporter;
}

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export async function sendEmail(msg: EmailMessage): Promise<{ delivered: boolean; mode: 'smtp' | 'log' }> {
  const mailer = getTransporter();
  if (!mailer) {
    // Configured without external SMTP credentials: record non-sensitive delivery event
    return { delivered: false, mode: 'log' };
  }

  try {
    await mailer.sendMail({
      from: env.smtp.from,
      to: msg.to,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
    });
    return { delivered: true, mode: 'smtp' };
  } catch {
    return { delivered: false, mode: 'smtp' };
  }
}
