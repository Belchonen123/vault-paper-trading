import "server-only";

import * as React from "react";
import { Resend } from "resend";

import { MilestoneEmail } from "@/lib/email/templates/milestone-email";
import { OrderFillEmail } from "@/lib/email/templates/order-fill-email";
import { PriceAlertEmail } from "@/lib/email/templates/price-alert-email";

let resend: Resend | null = null;

function getResend() {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;

  if (!resend) {
    resend = new Resend(apiKey);
  }

  return resend;
}

export async function sendNotificationEmail({
  to,
  type,
  title,
  body,
}: {
  to: string;
  type: string;
  title: string;
  body: string;
}) {
  const client = getResend();
  const from = process.env.NOTIFICATION_FROM_EMAIL ?? "Vault <onboarding@resend.dev>";

  if (!client) {
    return { skipped: true, reason: "RESEND_API_KEY is not configured." };
  }

  const react = getTemplate(type, title, body);

  return await client.emails.send({
    from,
    to,
    subject: title,
    react,
  });
}

function getTemplate(type: string, title: string, body: string) {
  if (type === "order_fill") {
    return React.createElement(OrderFillEmail, { title, body });
  }
  if (type === "milestone") {
    return React.createElement(MilestoneEmail, { title, body });
  }

  return React.createElement(PriceAlertEmail, { title, body });
}
