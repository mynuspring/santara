export type Channel = "sms" | "whatsapp";

/**
 * Messaging is behind this interface so the WhatsApp provider (Strive, the
 * WhatsApp Cloud API, or another BSP) can be chosen later without touching
 * order code.
 */
export type TemplateName = "order_confirmed" | "order_ready" | "phone_code";

export interface OutgoingMessage {
  /** E.164 phone number */
  to: string;
  channel: Channel;
  template: TemplateName;
  /** Values for the template placeholders */
  params: Record<string, string>;
  /** Plain-text rendering, for providers that send free text and for logs */
  text: string;
}

export interface SendResult {
  providerRef?: string;
}

export interface MessageSender {
  readonly name: string;
  send(message: OutgoingMessage): Promise<SendResult>;
}
