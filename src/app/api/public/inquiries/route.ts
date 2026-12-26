import { mkdir, appendFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { z } from "zod";

const inquirySchema = z.object({
  kind: z.enum(["trial", "demo", "contact"]),
  company: z.string().trim().min(2).max(120),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  country: z.string().trim().max(80).optional().or(z.literal("")),
  plan: z.string().trim().max(40).optional().or(z.literal("")),
  message: z.string().trim().max(2000).optional().or(z.literal("")),
});

type Inquiry = z.infer<typeof inquirySchema> & { receivedAt: string };

async function persistInquiry(record: Inquiry) {
  const dir = process.env.VERCEL ? "/tmp" : path.join(process.cwd(), "storage");
  await mkdir(dir, { recursive: true });
  await appendFile(path.join(dir, "saas-inquiries.jsonl"), `${JSON.stringify(record)}\n`, "utf8");
}

async function notifyInquiry(record: Inquiry) {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.replace(/\s+/g, "");
  const from = process.env.SMTP_FROM?.trim() || user;
  if (!user || !pass || !from) return false;

  const port = Number(process.env.SMTP_PORT || 587);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port,
    secure: port === 465,
    requireTLS: port === 587,
    auth: { user, pass },
  });

  const lines = [
    `Kind: ${record.kind}`,
    `Company: ${record.company}`,
    `Name: ${record.name}`,
    `Email: ${record.email}`,
    `Phone: ${record.phone || "-"}`,
    `Country: ${record.country || "-"}`,
    `Plan: ${record.plan || "-"}`,
    `Message: ${record.message || "-"}`,
    `Received: ${record.receivedAt}`,
  ];

  await transporter.sendMail({
    from,
    to: from,
    replyTo: record.email,
    subject: `Voyndra ${record.kind} request from ${record.company}`,
    text: lines.join("\n"),
  });
  return true;
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = inquirySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the required fields and try again." }, { status: 400 });
  }

  if (parsed.data.kind !== "contact" && (!parsed.data.phone || !parsed.data.country)) {
    return NextResponse.json({ error: "Phone and country are required." }, { status: 400 });
  }

  const record: Inquiry = {
    ...parsed.data,
    receivedAt: new Date().toISOString(),
  };

  let saved = false;
  try {
    await persistInquiry(record);
    saved = true;
  } catch (error) {
    console.error("Could not save Voyndra inquiry", error);
  }

  let emailed = false;
  try {
    emailed = await notifyInquiry(record);
  } catch (error) {
    console.error("Could not email Voyndra inquiry", error);
  }

  if (!saved && !emailed) {
    return NextResponse.json({ error: "Could not save the request. Try again." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
